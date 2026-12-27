'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { dirname, join } = require('node:path');
const { readFileSync } = require('node:fs');
const Ajv = require('ajv');
const simulate = require('node-tivo/test/simulator');
const schema = require('../config.schema.json');

// The API implementation lives beside Homebridge's public TypeScript exports.
// Keep this import in tests only. Production receives api from Homebridge.
const { HomebridgeAPI } = require(join(dirname(require.resolve('homebridge')), 'api.js'));

function load() {
    const api = new HomebridgeAPI();
    const plugins = {};
    for (const event of ['registerAccessory', 'registerPlatform']) {
        api.on(event, (alias, ctor, name) => {
            assert.equal(name, 'homebridge-tivo');
            plugins[alias] = ctor;
        });
    }
    require('..')(api);
    return { api, plugins };
}

test('UI schema accepts documented settings and rejects incomplete DVRs', () => {
    const validate = new Ajv().compile(schema.schema);
    const docs = readFileSync(join(__dirname, '../README.md'), 'utf8');
    const config = JSON.parse(docs.match(/```json\n([\s\S]+?)\n```/)[1]);
    assert.equal(schema.pluginAlias, config.platform);
    assert.equal(schema.pluginType, 'platform');
    assert.ok(validate(config));
    assert.ok(!validate({ devices: [{ name: 'Missing IP' }] }));
    assert.ok(!validate({ devices: [{ name: 'Missing IP', ip: '' }] }));
    assert.ok(!validate({ devices: [{ name: '', ip: '127.0.0.1' }] }));
    assert.ok(!validate({ devices: [] }));
    config.devices[0].channels[0].channel = 0;
    assert.ok(!validate(config));
});

test('Homebridge 2 registers a switch and publishes two independent TVs', async t => {
    const { api, plugins } = load();
    const { Characteristic: C, Service, Categories } = api.hap;
    const devices = [];
    for (const name of ['Den', 'Kitchen']) {
        const box = await simulate();
        t.after(() => box.close());
        devices.push({ ...box.config, name, commandDelay: 10, responseWait: 100,
            channels: [{ name: 'News', channel: 202 }] });
    }
    const sw = new plugins.tivo(console, devices[0]).getServices()[0];
    assert.equal(await sw.getCharacteristic(C.On).handleGetRequest(), true);
    let published;
    api.on('publishExternalAccessories', list => { published = list; });
    new plugins[schema.pluginAlias](console, { devices }, api);
    api.signalFinished();
    assert.equal(published.length, 2);
    assert.notEqual(published[0].UUID, published[1].UUID);
    for (const accessory of published) {
        assert.ok(accessory instanceof api.platformAccessory);
        assert.equal(accessory.category, Categories.TELEVISION);
    }
    const [den, kitchen] = published.map(a => a.getService(Service.Television));
    await den.getCharacteristic(C.ActiveIdentifier).handleSetRequest(202);
    assert.equal(await den.getCharacteristic(C.ActiveIdentifier).handleGetRequest(), 202);
    assert.equal(await kitchen.getCharacteristic(C.ActiveIdentifier).handleGetRequest(), 0);
    await kitchen.getCharacteristic(C.RemoteKey).handleSetRequest(C.RemoteKey.SELECT);
    api.signalShutdown();
});
