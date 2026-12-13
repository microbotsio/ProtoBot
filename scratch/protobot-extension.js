// ProtoBot extension for TurboWarp (Scratch 3)
//
// Drives a ProtoBot from Scratch over Bluetooth Low Energy (Web Bluetooth).
// Works with the official ProtoBot firmware, no changes needed: it uses the same
// BLE protocol as the MicroLink app (see src/ProtoBot_Ble.h / ProtoBot_Ble.cpp).
//
// Browser: Chrome or Edge (Windows, macOS, Linux, Android, ChromeOS).
// Not supported: iPhone/iPad, Firefox, Safari (no Web Bluetooth).
//
// Load it:
//   1. Open https://turbowarp.org/editor
//   2. Extensions (bottom left) -> Custom Extension -> Files -> pick this file
//   3. Tick "Run extension without sandbox" -> Load
//   4. Click "Connect ProtoBot" and pick your robot
//
// Everything robot-specific is in ROBOT below; adapt it there for other firmware.

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('ProtoBot needs "Run extension without sandbox" ticked when loading.');
  }

  // ---------------------------------------------------------------------------
  // Robot protocol (from ProtoBot_Ble.h / ProtoBot_Ble.cpp)
  // ---------------------------------------------------------------------------
  const ROBOT = {
    namePrefix: 'protobot',
    services: {
      main: '12345678-1234-1234-1234-123456789012',
      general: '12345678-1234-1234-1234-123456789015', // optional (battery)
    },
    chars: {
      // [x, y], 0..200, 100 = centre
      joystick: { service: 'main', uuid: 'abcd1234-abcd-1234-abcd-123456789012' },
      // [appReady, avoid, frontAvoid(bumper), faceNorth, eyesOn, R, G, B, speed 1..3, touch]
      settings: { service: 'main', uuid: 'dcba4330-dcba-4321-dcba-432123456789' },
      // write [on, shape, size 0..100, loop]; notifies [on] (0 = finished)
      shape: { service: 'main', uuid: 'dcba4327-dcba-4321-dcba-432123456789' },
      // notifies uint16 LE heading in degrees
      heading: { service: 'main', uuid: 'dcba4322-dcba-4321-dcba-432123456789' },
      // notifies uint8 0..100 %, 101 = charging, 102 = USB powered
      battery: { service: 'general', uuid: '56781234-5678-5678-5678-567812345671' },
    },
    shapes: { circle: 1, triangle: 2, square: 3, 'figure 8': 4 },
    speeds: { slow: 1, medium: 2, fast: 3 },
    // Joystick axes: +1 if a higher value means forward / right, -1 if reversed
    forwardSign: -1,
    rightSign: 1,
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const num = (v) => Scratch.Cast.toNumber(v);
  const str = (v) => Scratch.Cast.toString(v).toLowerCase();

  class ProtoBot {
    constructor(runtime) {
      this.device = null;
      this.chars = {};
      this.queue = Promise.resolve(); // Web Bluetooth: one GATT operation at a time
      this.heading = 0;
      this.battery = 0;
      this.shapeDone = null;
      this.settings = { bumper: 0, eyesOn: 0xff, r: 0, g: 0xff, b: 0, speed: 1 };
      // Scratch's red stop sign stops the robot too
      runtime.on('PROJECT_STOP_ALL', () => this.stop());
    }

    getInfo() {
      const menu = (items) => ({ acceptReporters: true, items });
      const arg = (type, defaultValue, m) => ({ type: Scratch.ArgumentType[type], defaultValue, menu: m });
      return {
        id: 'protobot',
        name: 'ProtoBot',
        color1: '#ff7a00',
        color2: '#e06a00',
        color3: '#c05a00',
        blocks: [
          { func: 'connect', blockType: Scratch.BlockType.BUTTON, text: 'Connect ProtoBot' },
          { opcode: 'connected', blockType: Scratch.BlockType.BOOLEAN, text: 'connected?' },
          '---',
          {
            opcode: 'drive', blockType: Scratch.BlockType.COMMAND,
            text: 'drive [DIR] for [SECS] s',
            arguments: { DIR: arg('STRING', 'forward', 'dir'), SECS: arg('NUMBER', 1) },
          },
          {
            opcode: 'turn', blockType: Scratch.BlockType.COMMAND,
            text: 'turn [SIDE] for [SECS] s',
            arguments: { SIDE: arg('STRING', 'right', 'side'), SECS: arg('NUMBER', 0.5) },
          },
          {
            opcode: 'joystick', blockType: Scratch.BlockType.COMMAND,
            text: 'move with x [X] y [Y]',
            arguments: { X: arg('NUMBER', 0), Y: arg('NUMBER', 50) },
          },
          { opcode: 'stop', blockType: Scratch.BlockType.COMMAND, text: 'stop' },
          {
            opcode: 'setSpeed', blockType: Scratch.BlockType.COMMAND,
            text: 'set speed [LEVEL]',
            arguments: { LEVEL: arg('STRING', 'slow', 'speed') },
          },
          '---',
          {
            opcode: 'shape', blockType: Scratch.BlockType.COMMAND,
            text: 'draw [SHAPE] size [SIZE] and wait',
            arguments: { SHAPE: arg('STRING', 'square', 'shape'), SIZE: arg('NUMBER', 30) },
          },
          {
            opcode: 'eyes', blockType: Scratch.BlockType.COMMAND,
            text: 'set eyes to [COLOR]',
            arguments: { COLOR: arg('COLOR', '#00ff00') },
          },
          {
            opcode: 'bumper', blockType: Scratch.BlockType.COMMAND,
            text: 'bumper mode [ONOFF]',
            arguments: { ONOFF: arg('STRING', 'on', 'onoff') },
          },
          '---',
          { opcode: 'getHeading', blockType: Scratch.BlockType.REPORTER, text: 'heading' },
          { opcode: 'getBattery', blockType: Scratch.BlockType.REPORTER, text: 'battery %' },
        ],
        menus: {
          dir: menu(['forward', 'backward']),
          side: menu(['left', 'right']),
          shape: menu(Object.keys(ROBOT.shapes)),
          speed: menu(Object.keys(ROBOT.speeds)),
          onoff: { acceptReporters: false, items: ['on', 'off'] },
        },
      };
    }

    // ----------------------------------------------------------------- connect

    // Runs directly in the button click, so the browser allows the device picker
    connect() {
      if (!navigator.bluetooth) {
        alert('No Web Bluetooth here. Use Chrome or Edge (not iPhone/iPad, Firefox or Safari).');
        return;
      }
      navigator.bluetooth
        .requestDevice({
          filters: [{ namePrefix: ROBOT.namePrefix }, { services: [ROBOT.services.main] }],
          optionalServices: Object.values(ROBOT.services),
        })
        .then((device) => this.setup(device))
        .catch((e) => {
          if (e.name !== 'NotFoundError') alert('ProtoBot: could not connect (' + e.message + ')');
        });
    }

    async setup(device) {
      if (this.device && this.device !== device && this.device.gatt.connected) this.device.gatt.disconnect();
      this.device = device;
      this.chars = {};
      device.addEventListener('gattserverdisconnected', () => {
        this.chars = {};
        this.finishShape();
      });

      const server = await device.gatt.connect();
      const services = {};
      for (const [name, c] of Object.entries(ROBOT.chars)) {
        try {
          services[c.service] = services[c.service] || (await server.getPrimaryService(ROBOT.services[c.service]));
          this.chars[name] = await services[c.service].getCharacteristic(c.uuid);
        } catch (e) {
          console.warn('ProtoBot: ' + name + ' not available', e); // older/other firmware: block just does nothing
        }
      }

      await this.listen('shape', (v) => { if (v.getUint8(0) === 0) this.finishShape(); });
      await this.listen('heading', (v) => { if (v.byteLength >= 2) this.heading = v.getUint16(0, true); });
      await this.listen('battery', (v) => { this.battery = v.getUint8(0); });

      await this.sendXY(0, 0);
      await this.sendSettings();
    }

    async listen(name, handler) {
      const c = this.chars[name];
      if (!c) return;
      try {
        c.addEventListener('characteristicvaluechanged', (ev) => handler(ev.target.value));
        await c.startNotifications();
        handler(await c.readValue());
      } catch (e) { /* not readable or no notifications: keep last value */ }
    }

    // --------------------------------------------------------------- low level

    write(name, bytes) {
      const c = this.chars[name];
      if (!c) return Promise.resolve();
      const data = new Uint8Array(bytes);
      this.queue = this.queue
        .then(() => (c.writeValueWithResponse ? c.writeValueWithResponse(data) : c.writeValue(data)))
        .catch((e) => console.warn('ProtoBot: write ' + name + ' failed', e));
      return this.queue;
    }

    // x (right) and y (forward) in -100..100
    sendXY(x, y) {
      return this.write('joystick', [
        100 + ROBOT.rightSign * clamp(Math.round(x), -100, 100),
        100 + ROBOT.forwardSign * clamp(Math.round(y), -100, 100),
      ]);
    }

    sendSettings() {
      const s = this.settings;
      return this.write('settings', [1, 0, s.bumper, 0, s.eyesOn, s.r, s.g, s.b, s.speed, 0]);
    }

    finishShape() {
      if (this.shapeDone) this.shapeDone();
      this.shapeDone = null;
    }

    // ------------------------------------------------------------------ blocks

    connected() {
      return !!(this.device && this.device.gatt.connected && this.chars.joystick);
    }

    // The firmware drives at the 'set speed' level; joystick deflection only gives the direction
    async drive(args) {
      await this.sendXY(0, str(args.DIR) === 'backward' ? -100 : 100);
      await sleep(Math.max(0, num(args.SECS)) * 1000);
      await this.sendXY(0, 0);
    }

    async turn(args) {
      await this.sendXY(str(args.SIDE) === 'left' ? -100 : 100, 0);
      await sleep(Math.max(0, num(args.SECS)) * 1000);
      await this.sendXY(0, 0);
    }

    joystick(args) {
      return this.sendXY(num(args.X), num(args.Y));
    }

    stop() {
      if (!this.connected()) return;
      this.finishShape();
      return Promise.all([this.sendXY(0, 0), this.write('shape', [0, 1, 0, 0])]);
    }

    setSpeed(args) {
      const level = ROBOT.speeds[str(args.LEVEL)];
      if (!level) return;
      this.settings.speed = level;
      return this.sendSettings();
    }

    async shape(args) {
      const shape = ROBOT.shapes[str(args.SHAPE)];
      if (!shape || !this.chars.shape) return;
      this.finishShape();
      const done = new Promise((resolve) => { this.shapeDone = resolve; });
      await this.sendXY(0, 0);
      await this.write('shape', [1, shape, clamp(Math.round(num(args.SIZE)), 0, 100), 0]);
      await Promise.race([done, sleep(60000)]); // robot notifies 0 when finished
    }

    eyes(args) {
      const [r, g, b] = Scratch.Cast.toRgbColorList(args.COLOR);
      Object.assign(this.settings, { eyesOn: r || g || b ? 0xff : 0, r, g, b });
      return this.sendSettings();
    }

    bumper(args) {
      this.settings.bumper = str(args.ONOFF) === 'on' ? 1 : 0;
      return this.sendSettings();
    }

    getHeading() {
      return this.heading;
    }

    getBattery() {
      return Math.min(this.battery, 100); // 101 charging / 102 USB -> 100
    }
  }

  Scratch.extensions.register(new ProtoBot(Scratch.vm.runtime));
})(Scratch);
