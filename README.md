# homebridge-tivo

A Homebridge plugin for interfacing with a TiVo set top box.

## Installation

The TV support in this repository has not been released to npm yet. To test this source version in a development Homebridge installation, run `npm pack` from the checkout and install the resulting archive with `npm install -g ./homebridge-tivo-0.1.1.tgz` in the same environment as Homebridge. Choose either a switch or TV for each DVR.

## Switch configuration

Configuration sample:

```
"accessories": [
  {
    "accessory": "tivo",
    "name": "Living Room TiVo",
    "ip": "192.168.1.100",
    "port": 31339
  }
]
```

## Television mode

This branch requires Node.js 22.13+ and Homebridge 1.8+ on a supported Node version. Enable network control on the TiVo. Existing accessories continue to expose a switch and a custom channel characteristic. Apple Home may hide that custom characteristic.

To use TV controls, remove the switch for that box and add the following entry to Homebridge's `platforms` array, or configure the TiVoTV platform in Homebridge UI.

```json
{
  "platform": "TiVoTV",
  "devices": [{
    "name": "Living Room",
    "ip": "192.168.1.100",
    "serial": "lounge-dvr",
    "channels": [{"name": "News", "channel": 101}, {"name": "Sport", "channel": 202}]
  }]
}
```

Restart Homebridge. Pair each external television separately in Apple Home using the Homebridge pairing PIN. Keep the serial unique and stable across restarts. The platform logs and skips invalid configurations and duplicate device identifiers. Favourite channels appear as inputs. Use the iOS Remote for navigation, select, exit, information, transport and play/pause. Play/pause alternates starting with pause and can drift if another remote changes playback.

A silent TCP connection is treated as standby. Changes send one standby toggle and verify the result. Connection errors are reported separately. Real pairing, firmware behaviour and standby timing need hardware verification.

## Development

Run `npm ci` and `npm test` on Node.js 22.20+ or 24. Tests cover the Homebridge 2.6 API, legacy HAP services, the UI schema and independent loopback DVRs. This branch pins node-tivo to its tested Git commit until a compatible npm release is available.

Run the Test workflow manually or push a `v*` tag to build an installable `.tgz` archive after the tests pass. Download the homebridge-tivo artifact from the workflow run. This workflow never publishes to npm.
