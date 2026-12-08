import * as THREE from './lib/three/three.module.min.js';

// One rig carries all five expressions and posture silhouettes.
const poses = {
  resting:  {lift:-.17,stretch:.83,nod:.21,lean:-.17,eye:.095,brow:0,smile:.12,leaf:.44,fold:.91,pulse:.014,pace:1.75,bounce:0,wave:0,color:0x7864bc,sprout:0x9caf68},
  unwell:   {lift:-.16,stretch:.88,nod:.31,lean:.15,eye:.41,brow:-.34,smile:-.48,leaf:.63,fold:1.26,pulse:.011,pace:1.55,bounce:0,wave:.1,color:0x8272c1,sprout:0x9a9d56},
  growing:  {lift:-.02,stretch:.99,nod:.025,lean:.035,eye:.93,brow:.08,smile:.61,leaf:.87,fold:.42,pulse:.019,pace:2.25,bounce:.025,wave:.38,color:0x8266eb,sprout:0xbada70},
  healthy:  {lift:.035,stretch:1.021,nod:-.055,lean:-.055,eye:1.04,brow:.18,smile:1,leaf:1.01,fold:.12,pulse:.024,pace:2.9,bounce:.068,wave:.76,color:0x906ef4,sprout:0xcce884},
  thriving: {lift:.075,stretch:1.045,nod:-.11,lean:-.13,eye:1.08,brow:.26,smile:1.42,leaf:1.12,fold:-.12,pulse:.03,pace:3.55,bounce:.147,wave:1.18,color:0x9971fa,sprout:0xddf888}
};
const motionKeys = ['lift','stretch','nod','lean','eye','brow','smile','leaf','fold','pulse','pace','bounce','wave'];

function idleMotion(age,interval,start,duration) {
  const phase = age % interval - start;
  return phase > 0 && phase < duration ? Math.sin(Math.PI * phase / duration) ** 2 : 0;
}

function leafGeometry() {
  const rings = 20, sides = 12;
  const positions = [], indices = [];
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const width = Math.max(.002, Math.sin(Math.PI * t) ** .86 * .236 * (1.13 - t * .26));
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * 2 * Math.PI;
      positions.push(Math.cos(angle) * width + t * t * .11, t * .84, Math.sin(angle) * width * .34 + .19 * t * t);
      if (row === rings) continue;
      const current = row * sides + side;
      const next = row * sides + (side + 1) % sides;
      indices.push(current, current + sides, next, next, current + sides, next + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createRig() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const ball = new THREE.SphereGeometry(1, 40, 28);
  const silhouette = ball.clone();
  const points = silhouette.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    const taper = 1 - y * .09;
    points.setXYZ(i, points.getX(i) * taper, y + .04 * (1 - y * y), points.getZ(i) * taper);
  }
  silhouette.computeVertexNormals();

  const velvet = color => new THREE.MeshPhysicalMaterial({color, roughness:.57, sheen:.85, sheenRoughness:.65, sheenColor:0xd3bbff, clearcoat:.055});
  const satin = color => new THREE.MeshStandardMaterial({color, roughness:.57});
  const skin = velvet(poses.resting.color);
  const cheek = velvet(0xb89aff);
  const pads = velvet(0x6751c0);
  const browMaterial = satin(0x4d3a87);
  const fleck = satin(0xdab6fb);
  const ink = new THREE.MeshPhysicalMaterial({color:0x211339, roughness:.24, clearcoat:.58});
  const glint = new THREE.MeshBasicMaterial({color:0xfff5ff});
  const green = new THREE.MeshPhysicalMaterial({color:poses.resting.sprout, roughness:.4, sheen:.6, sheenColor:0xd7ffac, side:THREE.DoubleSide});
  const vein = satin(0x91b94b);
  const ellipsoid = (parent, material, position, scale, geometry = ball) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  };
  const line = (parent, material, path, radius) => {
    const curve = new THREE.CatmullRomCurve3(path.map(point => new THREE.Vector3(...point)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material);
    parent.add(mesh);
    return mesh;
  };

  ellipsoid(body, skin, [0,0,0], [1.07,1.02,.9], silhouette);
  const eyes = [], arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(.82*side,-.12,.01);
    ellipsoid(arm,skin,[.15*side,-.19,.035],[.258,.42,.312]);
    body.add(arm);
    arms.push(arm);
    const foot = ellipsoid(root, pads, [.53*side,-.83,.33], [.37,.235,.46]);
    foot.rotation.y = .19 * side;
    const blush = ellipsoid(body, cheek, [.65*side,-.2,.712], [.155,.073,.031]);
    blush.rotation.y = .49 * side;
    const eye = new THREE.Group();
    eye.position.set(.39*side,.065,.84);
    eye.rotation.y = .34 * side;
    ellipsoid(eye, pads,[0,0,0],[.16,.229,.046]);
    const pupil = new THREE.Group();
    ellipsoid(pupil, ink,[0,0,.03],[.124,.19,.06]);
    ellipsoid(pupil, glint,[-.036,.066,.082],[.036,.04,.012]);
    ellipsoid(pupil, glint,[.037,-.047,.082],[.014,.014,.008]);
    eye.add(pupil);
    body.add(eye);
    const brow = line(body,browMaterial,[[.27*side,.345,.822],[.385*side,.376,.825],[.485*side,.35,.776]],.017);
    for (let index=0; index<3; index++) {
      const x = (.56 + index*.061)*side;
      ellipsoid(body,fleck,[x,-.147 - (index%2)*.033,.80 - index*.045],[.017,.013,.012]);
    }
    eyes.push({eye,pupil,brow,side});
  }
  const mouth = new THREE.Group();
  mouth.position.set(0,-.23,.884);
  body.add(mouth);
  const smile = line(mouth, ink, [[-.115,.026,-.005],[-.057,-.027,.005],[0,-.04,.01],[.061,-.026,.004],[.115,.031,-.006]], .021);
  const lowerLip = ellipsoid(mouth,cheek,[.018,-.035,.032],[.047,.016,.018]);
  const yawn = ellipsoid(mouth,ink,[0,-.025,.014],[.065,.071,.024]);

  const sprout = new THREE.Group();
  sprout.position.set(.06,.89,-.055);
  body.add(sprout);
  line(sprout, green, [[0,0,0],[-.015,.18,0],[.035,.37,.008],[.025,.56,.02]], .056);
  const shape = leafGeometry();
  const leaves = [-1,1].map(side => {
    const leaf = new THREE.Group();
    leaf.position.set(.028,.37 + .05 * side,.018);
    sprout.add(leaf);
    ellipsoid(leaf, green,[0,0,0],[side === 1 ? 1 : .88,1,1],shape);
    line(leaf, vein, [[0,.025,.012],[.01,.25,.087],[.041,.51,.131],[.081,.73,.164]], .011);
    return leaf;
  });

  return {root,body,eyes,arms,mouth,smile,yawn,lowerLip,sprout,leaves,skin,green};
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(48,48,2,48,48,45);
  gradient.addColorStop(0,'rgba(10,4,26,.84)');
  gradient.addColorStop(.44,'rgba(10,4,26,.53)');
  gradient.addColorStop(1,'rgba(10,4,26,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,96,96);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.5,2.8),material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.14,-1.07,-.05);
  return {shadow,texture};
}

export function mountPoki(button, reduced) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  let renderer;
  try {
    const context = canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if (!context) return null;
    renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const camera = new THREE.OrthographicCamera(-2,2,2,-2,.1,32);
  camera.position.set(.16,2.2,8);
  camera.lookAt(0,.29,0);
  const scene = new THREE.Scene();
  const rig = createRig();
  const {shadow,texture} = contactShadow();
  scene.add(rig.root,shadow,new THREE.HemisphereLight(0xf3e6ff,0x514775,1.35));
  const light = (color, intensity, position) => {
    const source = new THREE.DirectionalLight(color,intensity);
    source.position.set(...position);
    scene.add(source);
  };
  light(0xffefd9,2.9,[-3,5,5]);
  light(0xb0bbff,1.45,[4,2,3]);
  light(0xe4cffb,2.65,[1,4,-4]);

  button.prepend(canvas);
  const listeners = new AbortController();
  const signal = listeners.signal;
  let state = 'resting', target = poses[state], pose = {...target};
  let frame = 0, last = 0, elapsed = 0, stateSince = 0, pet = 0, greeting = 0, nextBlink = 2.5, blinkAt = -1;
  let aimX = 0, aimY = 0, trackX = 0, trackY = 0;
  let visible = false, contextLost = false, disposed = false, needsResize = true;
  const skinColor = new THREE.Color(), leafColor = new THREE.Color();

  function requestDraw() {
    if (!disposed && !frame && visible && !contextLost && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (!visible || contextLost || document.hidden || disposed) { last = 0; return; }
    if (needsResize) {
      const {clientWidth:width,clientHeight:height} = button;
      if (!width || !height) return;
      const aspect = width / height;
      const vertical = Math.max(1.96,1.36 / aspect);
      camera.left = -vertical * aspect;
      camera.right = vertical * aspect;
      camera.top = vertical;
      camera.bottom = -vertical;
      camera.updateProjectionMatrix();
      renderer.setSize(width,height,false);
      needsResize = false;
    }
    const still = reduced.matches;
    if (!still && last && now-last < 14) { requestDraw(); return; }
    const dt = last ? Math.min(.05,(now-last)/1000) : 1/60;
    last = now;
    if (!still) elapsed += dt;
    const ease = still ? 1 : 1 - Math.exp(-dt * 5.4);
    for (const key of motionKeys) {
      pose[key] += (target[key] - pose[key]) * ease;
    }
    trackX += ((still ? 0 : aimX) - trackX) * ease;
    trackY += ((still ? 0 : aimY) - trackY) * ease;
    rig.skin.color.lerp(skinColor.setHex(target.color),ease);
    rig.green.color.lerp(leafColor.setHex(target.sprout),ease);

    const t = still ? 0 : elapsed;
    const age = still ? 0 : elapsed - stateSince;
    const breathe = Math.sin(t * pose.pace) * pose.pulse;
    if (pet > 0) pet = Math.max(0,pet - dt);
    const reaction = still || !pet ? 0 : Math.sin((1 - pet) * Math.PI) * Math.cos((1 - pet) * 7);
    const play = idleMotion(age,7.9,1.5,1.45);
    const stretch = idleMotion(age,11,4.2,2.6) * (state === 'growing' ? .055 : pose.wave*.035);
    const curiosity = idleMotion(age,9.2,3.1,2.5) * pose.wave;
    if (greeting > 0) greeting = Math.max(0,greeting-dt);
    const wave = pose.wave * (still ? 0 : Math.max(idleMotion(age,10.5,3.6,1.85),Math.sin(greeting/1.35*Math.PI)));

    const doze = idleMotion(age,14,5.5,2.2) * (state === 'resting' ? 1 : state === 'unwell' ? .66 : 0);
    const jump = pose.bounce * play * Math.max(0,Math.sin(age * 7.5)) ** 2;
    rig.root.position.y = jump + Math.max(0,reaction) * .14;
    rig.body.position.y = pose.lift;
    rig.body.scale.set(1 - breathe * .45 - stretch * .35,pose.stretch + breathe + stretch + reaction * .065,1);
    rig.body.rotation.set(pose.nod - trackY * .15 - doze * .09,trackX * .28 + stretch + curiosity * .18,pose.lean + Math.sin(t * 1.7) * pose.bounce - reaction * .11);
    rig.sprout.scale.setScalar(pose.leaf);
    rig.sprout.rotation.set(pose.fold * .63 + reaction * .32,0,pose.fold * -.48 + Math.sin(t * 3) * pose.bounce);
    rig.leaves[0].rotation.set(.18 + pose.fold * .2,-.17,.93 + pose.fold * .36);
    rig.leaves[1].rotation.set(.03,.14,-.77 - pose.fold * .38);
    rig.arms.forEach((arm,index) => {
      const side = index === 0 ? -1 : 1;
      arm.rotation.z = side * (.12 + jump * 3.7 + stretch * 5 + reaction * .33);
      arm.rotation.x = .07 + reaction * .2;
      if (index === 1) {
        arm.rotation.z += wave * (1.7 + .25*Math.sin(t*15));
        arm.rotation.x += wave * .46;
      }
    });
    if (!still && state !== 'resting' && t > nextBlink) {
      blinkAt = t;
      nextBlink = t + 3.1 + (Math.sin(t * 19) + 1) * 1.1;
    }
    const blink = !still && t >= blinkAt && t - blinkAt < .18 ? Math.sin((t - blinkAt) / .18 * Math.PI) : 0;
    rig.eyes.forEach(({eye,pupil,brow,side}) => {
      eye.scale.y = Math.max(.075,pose.eye * (1 - blink * .93 - Math.abs(reaction) * .38));
      pupil.position.set(trackX * .035 + curiosity*.019,trackY * .029,0);
      brow.position.y = pose.brow*.10 + curiosity*.047*side;
      brow.rotation.z = side*pose.brow*.44;
      brow.position.x = -side * pose.brow*.11;
    });
    const mouthOpening = Math.max(doze*.8,Math.abs(reaction)*.55,Math.max(0,pose.smile-1)*.86);
    rig.smile.scale.set(1+Math.max(0,pose.smile)*.21,pose.smile*(1-doze*.81),1);
    rig.yawn.visible = mouthOpening > .025;
    rig.yawn.scale.set(.065 * (mouthOpening+.4),.09 * mouthOpening,.024);
    rig.lowerLip.visible = mouthOpening > .25;
    rig.lowerLip.scale.set(.042,.015*mouthOpening,.017);
    shadow.scale.setScalar(1 + rig.root.position.y * .18);
    shadow.material.opacity = .95 - rig.root.position.y * 1.1;
    renderer.render(scene,camera);
    button.dataset.webgl = 'ready';
    if (!still) requestDraw();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    requestDraw();
  });
  intersection.observe(button);
  const resize = new ResizeObserver(() => { needsResize = true; requestDraw(); });
  resize.observe(button);
  document.addEventListener('visibilitychange',() => { last = 0; requestDraw(); },{signal});
  reduced.addEventListener('change',requestDraw,{signal});
  const stage = button.closest('.poki-panel');
  stage.addEventListener('pointermove',event => {
    if (event.pointerType === 'touch' || state === 'resting') return;
    const rect = button.getBoundingClientRect();
    aimX = THREE.MathUtils.clamp((event.clientX - rect.left - rect.width/2) / (rect.width/2),-1,1);
    aimY = THREE.MathUtils.clamp((rect.top + rect.height/2 - event.clientY) / (rect.height/2),-1,1);
  },{signal,passive:true});
  stage.addEventListener('pointerleave',() => { aimX = aimY = 0; },{signal});
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    contextLost = true;
    delete button.dataset.webgl;
  },{signal});
  canvas.addEventListener('webglcontextrestored',() => {
    contextLost = false;
    needsResize = true;
    last = 0;
    requestDraw();
  },{signal});

  return {
    setState(value) {
      if (value !== state) stateSince = elapsed;
      state = value;
      target = poses[state];
      if (state === 'resting') aimX = aimY = 0;
      requestDraw();
    },
    pet() { pet = 1; requestDraw(); },
    greet() { greeting = 1.35; requestDraw(); },
    dispose() {
      disposed = true;
      listeners.abort();
      intersection.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      const resources = new Set([texture]);
      scene.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) resources.add(object.material);
      });
      resources.forEach(resource => resource.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
