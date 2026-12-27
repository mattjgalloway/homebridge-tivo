'use strict';

const { Device } = require('node-tivo');
const plugin = 'homebridge-tivo';

module.exports = function register(api) {
    const { Service, Characteristic: C, Categories, uuid, Formats, Perms } = api.hap;

    function identify(info, config) {
        return info.setCharacteristic(C.Name, config.name)
            .setCharacteristic(C.Manufacturer, 'TiVo')
            .setCharacteristic(C.Model, 'DVR')
            .setCharacteristic(C.SerialNumber, config.serial || config.ip);
    }

    class SwitchAccessory {
        constructor(log, config) {
            const device = new Device(config);
            const service = new Service.Switch(config.name);
            service.getCharacteristic(C.On)
                .onGet(() => device.power())
                .onSet(value => device.setPower(Boolean(value)));
            const channel = new C('Channel', '212131F4-2E14-4FF4-AE13-C97C3232499D', {
                format: Formats.STRING, perms: [Perms.PAIRED_READ, Perms.PAIRED_WRITE, Perms.NOTIFY]
            });
            service.addCharacteristic(channel).onGet(async () => (await device.channel()) || '')
                .onSet(value => device.tune(value));
            this.services = [service, identify(new Service.AccessoryInformation(), config)];
        }

        getServices() { return this.services; }
    }

    const keys = new Map([
        ['REWIND', 'REVERSE'], ['FAST_FORWARD', 'FORWARD'], ['NEXT_TRACK', 'ADVANCE'],
        ['PREVIOUS_TRACK', 'REPLAY'], ['ARROW_UP', 'UP'], ['ARROW_DOWN', 'DOWN'],
        ['ARROW_LEFT', 'LEFT'], ['ARROW_RIGHT', 'RIGHT'], ['SELECT', 'SELECT'],
        ['BACK', 'EXIT'], ['EXIT', 'EXIT'], ['INFORMATION', 'INFO']
    ].map(([key, code]) => [C.RemoteKey[key], code]));

    function television(config) {
        if (!config?.name?.trim() || !config.ip?.trim()) {
            throw new Error('Provide both a name and an address');
        }
        const device = new Device(config);
        const id = config.serial || config.ip + ':' + (config.port ?? 31339);
        const accessory = new api.platformAccessory(config.name, uuid.generate(plugin + ':' + id),
            Categories.TELEVISION);
        accessory.category = Categories.TELEVISION;
        identify(accessory.getService(Service.AccessoryInformation), config);
        const tv = accessory.addService(Service.Television, config.name);
        tv.setPrimaryService();
        tv.setCharacteristic(C.ConfiguredName, config.name)
            .setCharacteristic(C.SleepDiscoveryMode, C.SleepDiscoveryMode.ALWAYS_DISCOVERABLE);
        tv.getCharacteristic(C.Active)
            .onGet(async () => Number(await device.power()))
            .onSet(value => device.setPower(value === C.Active.ACTIVE));

        const channels = new Set();
        for (const { channel, name } of config.channels || []) {
            const number = Number(channel);
            if (!name?.trim() || !/^\d{1,5}$/.test(channel) || !number || channels.has(number)) {
                throw new Error('Invalid or duplicate channel for ' + config.name);
            }
            channels.add(number);
            const input = accessory.addService(Service.InputSource, name, String(number));
            input.setCharacteristic(C.Identifier, number)
                .setCharacteristic(C.ConfiguredName, name)
                .setCharacteristic(C.InputSourceType, C.InputSourceType.TUNER)
                .setCharacteristic(C.IsConfigured, C.IsConfigured.CONFIGURED);
            tv.addLinkedService(input);
        }
        tv.getCharacteristic(C.ActiveIdentifier)
            .onGet(async () => {
                const number = Number(await device.channel());
                return channels.has(number) ? number : 0;
            })
            .onSet(value => {
                if (!channels.has(value)) throw new api.hap.HapStatusError(api.hap.HAPStatus.INVALID_VALUE_IN_REQUEST);
                return device.tune(value);
            });

        // The TiVo protocol does not report the current playback state.
        let paused = false;
        tv.getCharacteristic(C.RemoteKey).onSet(async key => {
            if (key === C.RemoteKey.PLAY_PAUSE) {
                await device.key(paused ? 'PLAY' : 'PAUSE');
                paused = !paused;
            } else if (keys.has(key)) {
                await device.key(keys.get(key));
            }
        });
        return accessory;
    }

    class TelevisionPlatform {
        constructor(log, config, bridge) {
            bridge.on('didFinishLaunching', () => {
                if (!Array.isArray(config?.devices)) {
                    log.error('TiVoTV needs a devices array');
                    return;
                }
                const devices = new Map();
                for (const box of config.devices) {
                    try {
                        const accessory = television(box);
                        if (devices.has(accessory.UUID)) throw new Error('Duplicate device identifier');
                        devices.set(accessory.UUID, accessory);
                    } catch (error) {
                        log.error('Skipping ' + (box?.name || 'unnamed TiVo') + ': ' + error.message);
                    }
                }
                if (devices.size) bridge.publishExternalAccessories(plugin, [...devices.values()]);
            });
        }
        configureAccessory() {} // External televisions are not cached bridge accessories.
    }

    api.registerAccessory(plugin, 'tivo', SwitchAccessory);
    api.registerPlatform(plugin, 'TiVoTV', TelevisionPlatform);
};
