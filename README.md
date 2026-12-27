# homebridge-tivo

[![Test](https://github.com/mattjgalloway/homebridge-tivo/actions/workflows/test.yml/badge.svg)](https://github.com/mattjgalloway/homebridge-tivo/actions/workflows/test.yml) · [MIT license](LICENSE)

Control a network-enabled TiVo DVR from Apple Home. The plugin sends commands directly to the DVR on your LAN. No separate TiVo control server is required.

| Choose | Behaviour | Configuration |
| --- | --- | --- |
| Television | Separately paired TV with remote keys and favourite channel inputs | `TiVoTV` in `platforms` |
| Switch | Existing power switch with a custom channel field | `tivo` in `accessories` |

Use one mode per DVR. Enable network remote control on each TiVo and check that Homebridge can reach TCP port 31339. Keep the device on a trusted LAN.

## Installation

The TV feature is available from this repository. Use Homebridge 1.8+ with a supported Node.js release (at least 22.13). For a development Homebridge installation, build and install the archive in the same environment as the Homebridge service.

```sh
git clone https://github.com/mattjgalloway/homebridge-tivo.git
cd homebridge-tivo
npm ci
npm test
npm pack
npm install -g ./homebridge-tivo-0.1.1.tgz
```

You can also download and unzip the archive from a manual [Test workflow](https://github.com/mattjgalloway/homebridge-tivo/actions/workflows/test.yml) run and use the last command. Back up your Homebridge configuration before switching modes.

## Television mode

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

## Switch mode

Keep the following entry in the Homebridge `accessories` array if you only want power control. Apple Home may hide the custom channel field. This is why a switch does not display playback or navigation buttons.

```json
{
  "accessory": "tivo",
  "name": "Living Room TiVo",
  "ip": "192.168.1.100",
  "port": 31339
}
```

## Troubleshooting

- **Only a switch appears.** Check that you installed the source build, removed the old switch for that DVR and added the platform. Look for a separate TV to pair in Apple Home.
- **TV missing.** Check the Homebridge logs for skipped entries. Give each device a unique serial, and use positive numeric channel numbers without duplicates.
- **No response.** Verify network control, the address and port. Some DVRs only accept one connection. Close other remotes and try again.
- **No hardware.** Run `node node_modules/node-tivo/test/simulator.js` from a development checkout after `npm ci`. Point a Homebridge instance on the same machine at `127.0.0.1`. The simulator starts on channel 101.

## Development

Run `npm ci` and `npm test` on Node.js 22.20+ or 24. Tests cover the Homebridge 2.6 API, legacy HAP services, the UI schema and independent loopback DVRs. This branch pins node-tivo to its tested Git commit until a compatible npm release is available.

Run the Test workflow manually or push a `v*` tag to build an installable `.tgz` archive after the tests pass. Download the homebridge-tivo artifact from the workflow run. This workflow never publishes to npm.
