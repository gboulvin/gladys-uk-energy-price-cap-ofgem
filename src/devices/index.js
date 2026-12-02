// -----------------------------------------------------------------------------
// Device registry. Each device type lives in its own file and exposes:
//   - key                        : short identifier (used in logs)
//   - deviceExternalId(gladys)   : the device external_id (for dispatch)
//   - buildDevice(gladys, config): the discovery payload sent to Gladys. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - onPoll(gladys, config)     (optional): periodic read
//   - actions                    (optional): manifest action handlers, keyed by
//     the action `key` declared in gladys-assistant-integration.json
//   - sceneTriggers              (optional): keys of the manifest
//     `scene_triggers` the device fires with `gladys.publishSceneEvent`
// -----------------------------------------------------------------------------

import { priceCap } from './priceCap.js';

export const DEVICE_BLUEPRINTS = [priceCap];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Build the discovery payload for Gladys (all devices). */
export function buildDiscoveredDevices(gladys, config) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys, config));
}

/** Find the blueprint that owns a device, from its external_id. */
export function findBlueprintByDevice(gladys, device) {
  return DEVICE_BLUEPRINTS.find((bp) => bp.deviceExternalId(gladys) === device.external_id);
}
