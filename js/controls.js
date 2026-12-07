import * as THREE from './three.js';

/**
 * Простой «орбитальный» осмотр: камера вращается вокруг экспоната.
 * Мышь / один палец — вращение, колесо / два пальца — приближение.
 */
export class OrbitView {
  constructor(camera, dom, target) {
    this.camera = camera;
    this.dom = dom;
    this.target = target.clone();
    this.theta = 0;          // азимут
    this.phi = 1.38;         // полярный угол от вертикали
    this.radius = 1.75;
    this.minRadius = 0.85;
    this.maxRadius = 3.0;
    this.minPhi = 0.55;
    this.maxPhi = 1.62;
    this.vTheta = 0;
    this.vPhi = 0;
    this.enabled = false;
    this.pointers = new Map();
    this.pinch = 0;

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp = this._onUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    dom.addEventListener('pointerdown', this._onDown);
    dom.addEventListener('pointermove', this._onMove);
    dom.addEventListener('pointerup', this._onUp);
    dom.addEventListener('pointercancel', this._onUp);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
  }

  reset() {
    this.theta = 0; this.phi = 1.38; this.radius = 1.5;
    this.vTheta = this.vPhi = 0;
  }

  _onDown(e) {
    if (!this.enabled) return;
    this.dom.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) this.pinch = this._pinchDist();
  }
  _onMove(e) {
    if (!this.enabled || !this.pointers.has(e.pointerId)) return;
    const p = this.pointers.get(e.pointerId);
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size === 1) {
      const k = 5.0 / Math.max(this.dom.clientHeight, 300);
      this.vTheta = -dx * k;
      this.vPhi = -dy * k;
      this.theta += this.vTheta;
      this.phi += this.vPhi;
    } else if (this.pointers.size === 2) {
      const d = this._pinchDist();
      if (this.pinch > 0) this.radius *= this.pinch / d;
      this.pinch = d;
    }
    this._clamp();
  }
  _onUp(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = 0;
  }
  _onWheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    this.radius *= Math.exp(e.deltaY * 0.0012);
    this._clamp();
  }
  _pinchDist() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  }
  _clamp() {
    this.phi = THREE.MathUtils.clamp(this.phi, this.minPhi, this.maxPhi);
    this.radius = THREE.MathUtils.clamp(this.radius, this.minRadius, this.maxRadius);
  }

  update() {
    if (this.pointers.size === 0) {
      this.theta += this.vTheta;
      this.phi += this.vPhi;
      this.vTheta *= 0.92;
      this.vPhi *= 0.92;
      this._clamp();
    }
    const s = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * s * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * s * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }
}

const ZEE = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Q_WORLD = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° вокруг X

/**
 * Взгляд по гироскопу (DeviceOrientationEvent) + запасное управление пальцем/мышью.
 * Камера стоит на месте, меняется только направление взгляда.
 */
export class HeadLook {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.enabled = false;
    this.orient = null;      // последние данные датчика
    this.lastEventAt = 0;
    this.deviceQ = new THREE.Quaternion();
    this.offsetQ = new THREE.Quaternion();
    this.targetYaw = 0;
    this.recenterUntil = 0;
    this.yaw = 0;
    this.pitch = -0.15;
    this.drag = null;
    this._euler = new THREE.Euler();
    this._q0 = new THREE.Quaternion();
    this._fwd = new THREE.Vector3();

    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null && e.beta == null && e.gamma == null) return;
      this.orient = { alpha: e.alpha || 0, beta: e.beta || 0, gamma: e.gamma || 0 };
      this.lastEventAt = performance.now();
    });
    const onOrientationChange = () => this.recenter(1200);
    window.addEventListener('orientationchange', onOrientationChange);
    screen.orientation?.addEventListener?.('change', onOrientationChange);

    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.drag = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.enabled || !this.drag || this.hasGyro()) return;
      const k = 2.6 / Math.max(dom.clientHeight, 300);
      this.yaw += (e.clientX - this.drag.x) * k;
      this.pitch += (e.clientY - this.drag.y) * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.3, 1.3);
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    });
    const end = () => { this.drag = null; };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
  }

  hasGyro() {
    return this.orient && performance.now() - this.lastEventAt < 1500;
  }

  /** Направить экспонат прямо перед взглядом (в течение duration мс). */
  recenter(duration = 0) {
    this.recenterUntil = performance.now() + duration;
    this._needRecenter = true;
  }

  start(targetYaw = 0) {
    this.enabled = true;
    this.targetYaw = targetYaw;
    this.yaw = targetYaw;
    this.pitch = -0.15;
    this.recenter(2500);
  }

  stop() {
    this.enabled = false;
    this.drag = null;
  }

  _screenAngle() {
    const a = screen.orientation?.angle ?? window.orientation ?? 0;
    return THREE.MathUtils.degToRad(a);
  }

  update() {
    if (!this.enabled) return;
    const cam = this.camera;
    if (this.hasGyro()) {
      const { alpha, beta, gamma } = this.orient;
      const d2r = THREE.MathUtils.degToRad;
      this._euler.set(d2r(beta), d2r(alpha), -d2r(gamma), 'YXZ');
      this.deviceQ.setFromEuler(this._euler);
      this.deviceQ.multiply(Q_WORLD);
      this.deviceQ.multiply(this._q0.setFromAxisAngle(ZEE, -this._screenAngle()));

      if (this._needRecenter || performance.now() < this.recenterUntil) {
        this._fwd.set(0, 0, -1).applyQuaternion(this.deviceQ);
        const currentYaw = Math.atan2(-this._fwd.x, -this._fwd.z);
        this.offsetQ.setFromAxisAngle(Y_AXIS, this.targetYaw - currentYaw);
        this._needRecenter = false;
      }
      cam.quaternion.multiplyQuaternions(this.offsetQ, this.deviceQ);
    } else {
      if (this._needRecenter) {
        this.yaw = this.targetYaw;
        this.pitch = -0.15;
        this._needRecenter = false;
      }
      this._euler.set(this.pitch, this.yaw, 0, 'YXZ');
      cam.quaternion.setFromEuler(this._euler);
    }
  }
}
