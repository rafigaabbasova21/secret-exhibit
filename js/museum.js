import * as THREE from './three.js';
import { OrbitView, HeadLook } from './controls.js';
import { createMaterials } from './materials.js';
import { buildTomyris } from './exhibits/tomyris.js';
import { buildHerodotus } from './exhibits/herodotus.js';
import { buildYurt } from './exhibits/yurt.js';

const ROOM = 12;            // зал 12 × 12 м
const ROOM_H = 5;
const PEDESTAL_H = 0.95;
const PEDESTAL_W = 0.56;
const VR_EYE = new THREE.Vector3(0, 1.5, 1.0);   // точка зрения в VR (неподвижна)
const ROTATION_SPEED = (Math.PI * 2) / 26;          // полный оборот за 26 с

const BUILDERS = { 1: buildTomyris, 2: buildHerodotus, 3: buildYurt };

export class Museum {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.maxDpr;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0b0c);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 40);
    this.stereo = new THREE.StereoCamera();
    this.stereo.eyeSep = 0.062;

    this.materials = createMaterials();
    this.exhibits = {};
    this.current = null;
    this.mode = 'menu';
    this.running = false;
    this.clock = new THREE.Clock();
    this.frameTimes = [];

    this._buildEnvironment();
    this._buildRoom();
    this._buildLights();

    this.turntable = new THREE.Group();
    this.turntable.position.y = PEDESTAL_H;
    this.scene.add(this.turntable);

    this.target = new THREE.Vector3(0, PEDESTAL_H + 0.3, 0);
    this.orbit = new OrbitView(this.camera, canvas, this.target);
    this.look = new HeadLook(this.camera, canvas);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', () => setTimeout(this._onResize, 300));
    this.resize();
    this._loop = this._loop.bind(this);
  }

  /* ---------- окружение для отражений металла ---------- */
  _buildEnvironment() {
    const env = new THREE.Scene();
    const box = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x4a4b50, side: THREE.BackSide }));
    box.position.y = 3;
    env.add(box);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: 0x0d0d0e }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    env.add(floor);
    const panel = (w, h, intensity, pos, look) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(intensity), side: THREE.DoubleSide });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.copy(pos);
      p.lookAt(look);
      env.add(p);
    };
    const c = new THREE.Vector3(0, 1.3, 0);
    panel(2.6, 2.6, 10, new THREE.Vector3(0, 5.8, 0.3), c);
    panel(4.0, 1.6, 4.0, new THREE.Vector3(5.8, 2.6, 1.5), c);
    panel(3.0, 1.8, 3.0, new THREE.Vector3(-5.8, 3.0, -1.0), c);
    panel(6.0, 2.2, 3.2, new THREE.Vector3(0.5, 2.6, 5.8), c);
    panel(2.0, 3.0, 2.2, new THREE.Vector3(-2.5, 3.0, -5.8), c);
    panel(3.0, 1.2, 2.0, new THREE.Vector3(-4.5, 1.2, 4.5), c);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(env, 0.035).texture;
    pmrem.dispose();
  }

  /* ---------- зал ---------- */
  _buildRoom() {
    const s = this.scene;
    const half = ROOM / 2;

    // Мраморный пол: текстура генерируется один раз на видеокарте
    const marble = this._bakeMarble(2048);
    marble.repeat.set(ROOM / 2.4, ROOM / 2.4);
    const floorMat = new THREE.MeshStandardMaterial({ map: marble, roughness: 0.16, metalness: 0, envMapIntensity: 0.55 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    // Стены тёмно-серые, со «запечённым» мягким светом настенных светильников
    const wallTex = this._wallTexture();
    const wallMat = new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false });
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM_H), wallMat);
      const a = (i * Math.PI) / 2;
      w.position.set(Math.sin(a) * -half, ROOM_H / 2, Math.cos(a) * -half);
      w.rotation.y = a;
      s.add(w);
    }
    // плинтус
    const baseMat = new THREE.MeshBasicMaterial({ color: 0x141416, toneMapped: false });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(ROOM, 0.09, 0.02), baseMat);
      const a = (i * Math.PI) / 2;
      b.position.set(Math.sin(a) * -(half - 0.01), 0.045, Math.cos(a) * -(half - 0.01));
      b.rotation.y = a;
      s.add(b);
    }

    // Потолок и точечные светильники
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM),
      new THREE.MeshBasicMaterial({ color: 0x0c0c0d, toneMapped: false }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = ROOM_H;
    s.add(ceil);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3dc, toneMapped: false });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x1c1c1e, toneMapped: false });
    const lamp = (x, z, r) => {
      const rim = new THREE.Mesh(new THREE.CircleGeometry(r * 1.6, 32), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, ROOM_H - 0.004, z);
      const l = new THREE.Mesh(new THREE.CircleGeometry(r, 32), lampMat);
      l.rotation.x = Math.PI / 2;
      l.position.set(x, ROOM_H - 0.008, z);
      s.add(rim, l);
    };
    lamp(0, 0.3, 0.09);
    for (const p of [-3, 0, 3]) {
      lamp(p, -half + 0.7, 0.05); lamp(p, half - 0.7, 0.05);
      lamp(-half + 0.7, p, 0.05); lamp(half - 0.7, p, 0.05);
    }

    // Постамент
    const shape = new THREE.Shape();
    const hw = PEDESTAL_W / 2, rr = 0.012;
    shape.moveTo(-hw + rr, -hw);
    shape.lineTo(hw - rr, -hw); shape.quadraticCurveTo(hw, -hw, hw, -hw + rr);
    shape.lineTo(hw, hw - rr); shape.quadraticCurveTo(hw, hw, hw - rr, hw);
    shape.lineTo(-hw + rr, hw); shape.quadraticCurveTo(-hw, hw, -hw, hw - rr);
    shape.lineTo(-hw, -hw + rr); shape.quadraticCurveTo(-hw, -hw, -hw + rr, -hw);
    const pg = new THREE.ExtrudeGeometry(shape, {
      depth: PEDESTAL_H - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4,
    });
    pg.rotateX(-Math.PI / 2);
    pg.translate(0, 0.003, 0);
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.55, metalness: 0, envMapIntensity: 0.5 });
    const pedestal = new THREE.Mesh(pg, pedestalMat);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    s.add(pedestal);
    const kick = new THREE.Mesh(new THREE.BoxGeometry(PEDESTAL_W - 0.04, 0.05, PEDESTAL_W - 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.8 }));
    kick.position.y = 0.025;
    s.add(kick);
  }

  _bakeMarble(size) {
    const rt = new THREE.WebGLRenderTarget(size, size, {
      generateMipmaps: true,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()),
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
    });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTiles: { value: 3 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec2 vUv;
        uniform float uTiles;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a*n2(p); p = p*2.02 + 3.1; a *= 0.5; } return s; }
        void main(){
          vec2 t = vUv * uTiles;
          vec2 id = floor(t);
          vec2 f = fract(t);
          vec2 p = f * 1.5 + id * 7.31;
          float rot = h21(id + 0.37) * 3.14159;
          vec2 d = vec2(cos(rot), sin(rot));
          float w = fbm(p * 1.3);
          float s1 = dot(p, d) * 2.0 + w * 7.0;
          float v1 = pow(1.0 - abs(sin(s1)), 14.0);
          float w2 = fbm(p * 2.7 + 9.0);
          float v2 = pow(1.0 - abs(sin(dot(p, vec2(-d.y, d.x)) * 2.4 + w2 * 6.0)), 34.0);
          float cloud = smoothstep(0.25, 0.75, fbm(p * 0.9 + 21.0));
          float speck = fbm(p * 14.0);
          // тёмно-серый мрамор с белыми прожилками
          vec3 base = mix(vec3(0.05, 0.05, 0.053), vec3(0.13, 0.127, 0.124), cloud);
          base *= 0.92 + 0.16 * speck;
          vec3 vein = vec3(0.52, 0.50, 0.47);
          float dark = pow(1.0 - abs(sin(dot(p, d) * 1.1 + w2 * 5.0)), 10.0);
          vec3 col = mix(base, vein, clamp(v1 * 0.45 + v2 * 0.3, 0.0, 1.0));
          col = mix(col, vec3(0.025), dark * 0.25);
          float g = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
          col = mix(vec3(0.01), col, smoothstep(0.0015, 0.0045, g));
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    const sc = new THREE.Scene();
    sc.add(quad);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const prevTone = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(sc, cam);
    this.renderer.setRenderTarget(null);
    this.renderer.toneMapping = prevTone;
    mat.dispose(); quad.geometry.dispose();
    // значения в шейдере линейные — оставляем текстуру в линейном пространстве
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt.texture;
  }

  _wallTexture() {
    const W = 1024, H = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#26272a');
    grad.addColorStop(0.35, '#323336');
    grad.addColorStop(1, '#1f2022');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // мягкие световые «веера» от потолочных светильников
    for (const fx of [0.25, 0.5, 0.75]) {
      g.save();
      g.translate(fx * W, 0);
      g.scale(1, 2.4);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, 150);
      rg.addColorStop(0, 'rgba(255, 238, 214, 0.20)');
      rg.addColorStop(0.5, 'rgba(255, 238, 214, 0.07)');
      rg.addColorStop(1, 'rgba(255, 238, 214, 0)');
      g.fillStyle = rg;
      g.fillRect(-160, 0, 320, 160);
      g.restore();
    }
    // лёгкая фактура штукатурки
    const img = g.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 5;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /* ---------- свет ---------- */
  _buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xc9ccd2, 0x1a1816, 0.8));

    const aim = new THREE.Object3D();
    aim.position.set(0, PEDESTAL_H + 0.28, 0);
    s.add(aim);

    // Главный мягкий свет сверху — с тенями
    const key = new THREE.SpotLight(0xfff1dc, 95, 0, 0.36, 0.75, 2);
    key.position.set(0, ROOM_H - 0.05, 0.3);
    key.target = aim;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.015;
    s.add(key);

    // Заполняющий свет спереди-сбоку и контровой сзади
    const fill = new THREE.SpotLight(0xffe9cf, 42, 0, 0.22, 1, 2);
    fill.position.set(2.2, 3.8, 2.8);
    fill.target = aim;
    s.add(fill);
    const rim = new THREE.SpotLight(0xdfe6ff, 18, 0, 0.22, 1, 2);
    rim.position.set(-2.4, 3.9, -2.2);
    rim.target = aim;
    s.add(rim);
    this.lights = { key, fill, rim };
  }

  /* ---------- экспонат ---------- */
  async setExhibit(id) {
    if (this.current) this.turntable.remove(this.current.group);
    if (!this.exhibits[id]) this.exhibits[id] = BUILDERS[id](this.materials);
    this.current = this.exhibits[id];
    if (this.current.ready) await this.current.ready; // модели-сканы загружаются из файла
    this.turntable.add(this.current.group);
    this.turntable.rotation.y = 0;
    this.target.set(0, PEDESTAL_H + this.current.viewHeight * 0.9, 0);
    this.orbit.target.copy(this.target);
    this.orbit.reset();
    // компиляция шейдеров заранее, чтобы не было рывка
    this.renderer.compile(this.scene, this.camera);
  }

  setMode(mode) {
    this.mode = mode;
    this.orbit.enabled = mode === 'view';
    if (mode === 'vr') {
      this.camera.position.copy(VR_EYE);
      this.camera.fov = 80;
      this.look.start(0);
    } else {
      this.look.stop();
      this.camera.fov = 42;
    }
    this.resize();
  }

  recenter() {
    if (this.mode === 'vr') this.look.recenter(0);
  }

  /* ---------- цикл отрисовки ---------- */
  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    this.renderer.setAnimationLoop(this._loop);
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.mode === 'vr' ? (w / 2) / h : w / h;
    // в портрете держим экспонат целиком в кадре
    if (this.mode !== 'vr') this.camera.fov = w < h ? 58 : 42;
    this.camera.updateProjectionMatrix();
  }

  _adaptQuality(dt) {
    // Если телефон не успевает (< ~40 кадров/с), немного снижаем разрешение.
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 0.026 && this.dpr > 1.0) {
      this.dpr = Math.max(1.0, this.dpr - 0.25);
      this.resize();
    }
  }

  _loop() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.turntable.rotation.y += ROTATION_SPEED * dt;
    this._adaptQuality(dt);

    const r = this.renderer;
    if (this.mode === 'vr') {
      this.look.update();
      this.camera.updateMatrixWorld();
      this.camera.focus = 3;
      this.stereo.update(this.camera);
      const size = r.getSize(new THREE.Vector2());
      const half = Math.floor(size.x / 2);
      const gap = 2;
      r.setScissorTest(true);
      r.setClearColor(0x000000, 1);
      r.setViewport(0, 0, size.x, size.y);
      r.setScissor(0, 0, size.x, size.y);
      r.clear();
      r.setViewport(0, 0, half - gap, size.y);
      r.setScissor(0, 0, half - gap, size.y);
      r.render(this.scene, this.stereo.cameraL);
      r.setViewport(half + gap, 0, half - gap, size.y);
      r.setScissor(half + gap, 0, half - gap, size.y);
      r.render(this.scene, this.stereo.cameraR);
      r.setScissorTest(false);
    } else {
      if (this.mode === 'view') {
        this.orbit.update();
      } else {
        // заставка за меню: камера медленно «дышит»
        const t = performance.now() / 1000;
        this.orbit.theta = Math.sin(t * 0.15) * 0.35;
        this.orbit.update();
      }
      const size = r.getSize(new THREE.Vector2());
      r.setViewport(0, 0, size.x, size.y);
      r.render(this.scene, this.camera);
    }
  }
}
