// Presence, watch time, save and download tracking are turned off.
// The empty functions stay because player.js, share.js and main.js import them.
export function init() {}
export function getTelemetryUid() { return null; }
export function refreshTelemetry() {}
export function countSave() {}
export function countDownload() {}
export function noteWatch() {}
export function noteComplete() {}
