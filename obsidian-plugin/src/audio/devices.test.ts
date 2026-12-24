// src/audio/devices.test.ts
// Pure device-choice logic: id match > label match > default.
import { describe, expect, it } from "vitest";
import { chooseDevice, micOptions } from "./devices";

const list = [
  { deviceId: "default", label: "Default" },
  { deviceId: "abc", label: "Headset Microphone" },
  { deviceId: "xyz", label: "Webcam Mic" },
];

describe("chooseDevice", () => {
  it("prefers exact id match", () => {
    expect(chooseDevice({ id: "abc", label: "old name" }, list)).toBe("abc");
  });
  it("falls back to label match when the id changed (Bluetooth re-pair)", () => {
    expect(chooseDevice({ id: "GONE", label: "Headset Microphone" }, list)).toBe("abc");
  });
  it("falls back to default when nothing matches or no preference", () => {
    expect(chooseDevice({ id: "GONE", label: "GONE" }, list)).toBe("default");
    expect(chooseDevice(null, list)).toBe("default");
  });
});

describe("micOptions", () => {
  it("lists the system default first, then the connected devices", () => {
    expect(micOptions(list, { id: "default", label: "" })).toEqual([
      { value: "default", label: "System default" },
      { value: "abc", label: "Headset Microphone" },
      { value: "xyz", label: "Webcam Mic" },
    ]);
  });

  // Without this entry the settings field shows nothing, and the user cannot
  // tell that a device is saved and missing.
  it("adds the saved microphone as not connected when it is absent", () => {
    const options = micOptions(list, { id: "gone", label: "Bluetooth Headset" });
    expect(options[options.length - 1]).toEqual({ value: "gone", label: "Bluetooth Headset (not connected)" });
  });

  it("does not add a second entry when the saved microphone is connected", () => {
    expect(micOptions(list, { id: "abc", label: "Headset Microphone" })).toHaveLength(3);
  });

  it("names a missing microphone without a saved label", () => {
    const options = micOptions(list, { id: "gone", label: "" });
    expect(options[options.length - 1].label).toBe("Saved microphone (not connected)");
  });

  it("labels a connected device without a label by the start of its id", () => {
    expect(micOptions([{ deviceId: "0123456789abcdef", label: "" }], { id: "default", label: "" })[1])
      .toEqual({ value: "0123456789abcdef", label: "01234567" });
  });
});
