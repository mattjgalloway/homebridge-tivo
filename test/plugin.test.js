'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const hap = require('hap-nodejs');
const simulate = require('node-tivo/test/simulator');
const { Service, Characteristic: C } = hap;

async function setup(t) {
    const box = await simulate();
    t.after(() => box.close());
    const api = {
        hap, platformAccessory: hap.Accessory,
        registerAccessory(plugin, name, ctor) { this[name] = ctor; },
        registerPlatform(plugin, name, ctor) { this[name] = ctor; },
        on(event, callback) { assert.equal(event, 'didFinishLaunching'); this.launch = callback; },
        publishExternalAccessories(plugin, list) { this.list = list; }
    };
    require('..')(api);
    const config = { ...box.config, name: 'Living Room', responseWait: 90, commandDelay: 5 };
    return { api, config, box };
}

test('existing switch and channel UUID still work', async t => {
    const { api, config } = await setup(t);
    const services = new api.tivo(console, config).getServices();
    const sw = services.find(s => s.UUID === Service.Switch.UUID);
    const power = sw.getCharacteristic(C.On);
    assert.equal(await power.handleGetRequest(), true);
    const channel = sw.characteristics.find(c => c.UUID === '212131F4-2E14-4FF4-AE13-C97C3232499D');
    await channel.handleSetRequest('203');
    assert.equal(await channel.handleGetRequest(), '203');
    await power.handleSetRequest(false);
    assert.equal(await power.handleGetRequest(), false);
});

test('publish external television, select favourite and send remote keys', async t => {
    const { api, config, box } = await setup(t);
    config.channels = [{ name: 'News', channel: '101' }, { name: 'Sport', channel: '202' }];
    new api.TiVoTV(console, { devices: [config] }, api);
    api.launch();
    const [accessory] = api.list;
    assert.equal(accessory.category, hap.Categories.TELEVISION);
    const tv = accessory.getService(Service.Television);
    assert.equal(tv.linkedServices.length, 2);
    const input = tv.getCharacteristic(C.ActiveIdentifier);
    assert.equal(await input.handleGetRequest(), 101);
    await input.handleSetRequest(202);
    assert.equal(await input.handleGetRequest(), 202);
    await assert.rejects(input.handleSetRequest(303));
    const key = tv.getCharacteristic(C.RemoteKey);
    for (const code of [C.RemoteKey.ARROW_UP, C.RemoteKey.PLAY_PAUSE, C.RemoteKey.PLAY_PAUSE]) {
        await key.handleSetRequest(code);
    }
    assert.deepEqual(box.commands, ['SETCH 202', 'IRCODE UP', 'IRCODE PAUSE', 'IRCODE PLAY']);
    const active = tv.getCharacteristic(C.Active);
    await active.handleSetRequest(C.Active.INACTIVE);
    assert.equal(await active.handleGetRequest(), C.Active.INACTIVE);
});

test('invalid devices and duplicate IDs do not stop the rest of Homebridge', async t => {
    const { api, config } = await setup(t);
    const problems = [];
    const log = { error: message => problems.push(message) };
    const devices = [
        { ...config, name: 'Missing address', ip: '' },
        { ...config, name: 'Bad favourite', channels: [{ name: 'Bad', channel: '1\r2' }] },
        config,
        { ...config, name: 'Duplicate' }
    ];
    new api.TiVoTV(log, { devices }, api);
    api.launch();
    assert.equal(api.list.length, 1);
    assert.equal(api.list[0].displayName, 'Living Room');
    assert.equal(problems.length, 3);
    assert.match(problems[0], /Missing address/);
    assert.match(problems[1], /Bad favourite/);
    assert.match(problems[2], /Duplicate/);
});
