import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function KoraInterviewer3D({ status = 'idle', customPhotoUrl = '' }) {
  const mountRef = useRef(null);
  const statusRef = useRef(status);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    if (customPhotoUrl) return undefined;
    const container = mountRef.current;
    if (!container) return undefined;

    setLoaded(false);
    const width = container.clientWidth || 272;
    const height = container.clientHeight || 320;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161920);

    const camera = new THREE.PerspectiveCamera(26, width / height, 0.05, 50);
    camera.position.set(0, 1.56, 1.05);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio IBL environment for realistic skin, eye, and hair shading
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.52;

    // Warm studio 3-point portrait lighting
    const ambient = new THREE.AmbientLight(0xfff5ec, 0.42);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffe7d1, 1.85);
    keyLight.position.set(1.1, 2.2, 2.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd2def0, 0.65);
    fillLight.position.set(-1.8, 1.4, 1.6);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xd4933e, 2.4, 6);
    rimLight.position.set(-0.85, 1.95, -0.95);
    scene.add(rimLight);

    // Subtle studio background bokeh
    const bokehGeo = new THREE.SphereGeometry(0.14, 16, 16);
    const b1 = new THREE.Mesh(
      bokehGeo,
      new THREE.MeshBasicMaterial({ color: 0xd4933e, transparent: true, opacity: 0.13 })
    );
    b1.position.set(-0.62, 1.82, -1.6);
    b1.scale.setScalar(1.8);
    const b2 = new THREE.Mesh(
      bokehGeo,
      new THREE.MeshBasicMaterial({ color: 0x647d9c, transparent: true, opacity: 0.11 })
    );
    b2.position.set(0.68, 1.62, -1.8);
    b2.scale.setScalar(1.5);
    scene.add(b1, b2);

    let avatarRoot = null;
    const bones = {};
    const morphMeshes = [];
    const baseBoneRot = {};

    const loader = new GLTFLoader();
    let disposed = false;

    loader.load(
      '/kora-avaturn.glb',
      (gltf) => {
        if (disposed) return;
        avatarRoot = gltf.scene;
        scene.add(avatarRoot);

        avatarRoot.traverse((obj) => {
          if (obj.isBone) {
            bones[obj.name] = obj;
          }
          if (obj.isMesh) {
            obj.frustumCulled = false;
            if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
              morphMeshes.push(obj);
            }
          }
        });

        // Natural relaxed shoulder/arm posture for Avaturn rig
        if (bones.LeftShoulder) bones.LeftShoulder.rotation.x -= 0.35;
        if (bones.RightShoulder) bones.RightShoulder.rotation.x -= 0.35;
        if (bones.LeftArm) bones.LeftArm.rotation.z -= 0.18;
        if (bones.RightArm) bones.RightArm.rotation.z += 0.18;

        // Slight head lift so she maintains natural direct eye contact
        if (bones.Head) bones.Head.rotation.x -= 0.05;

        // Save calibrated rest rotations
        ['Head', 'Neck', 'Spine1', 'Spine2', 'LeftEye', 'RightEye'].forEach((name) => {
          if (bones[name]) {
            baseBoneRot[name] = bones[name].rotation.clone();
          }
        });

        // Calibrate camera for crisp passport-size head-and-shoulders framing
        avatarRoot.updateMatrixWorld(true);
        const headWorld = new THREE.Vector3();
        const neckWorld = new THREE.Vector3();

        if (bones.Head) {
          bones.Head.getWorldPosition(headWorld);
        } else {
          const box = new THREE.Box3().setFromObject(avatarRoot);
          headWorld.set(0, box.max.y - 0.18, 0);
        }
        if (bones.Neck) {
          bones.Neck.getWorldPosition(neckWorld);
        } else {
          neckWorld.copy(headWorld).add(new THREE.Vector3(0, -0.1, 0));
        }

        // Frame from top of hair (with headroom) down to mid-chest/shoulders
        const passportCenterY = (headWorld.y + neckWorld.y) * 0.5 - 0.025;
        camera.position.set(0, passportCenterY + 0.02, 1.06);
        camera.lookAt(0, passportCenterY, 0);

        setLoaded(true);
      },
      undefined,
      (err) => {
        console.error('Failed to load 3D interviewer model:', err);
      }
    );

    const setMorph = (name, target, lerpFactor = 0.28) => {
      for (const mesh of morphMeshes) {
        const idx = mesh.morphTargetDictionary?.[name];
        if (idx !== undefined) {
          const cur = mesh.morphTargetInfluences[idx] || 0;
          mesh.morphTargetInfluences[idx] = THREE.MathUtils.lerp(cur, target, lerpFactor);
        }
      }
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 272;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let rafId;
    const clock = new THREE.Clock();
    const visemeNames = [
      'viseme_aa',
      'viseme_E',
      'viseme_O',
      'viseme_I',
      'viseme_U',
      'viseme_PP',
      'viseme_FF',
      'viseme_SS',
    ];

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const st = statusRef.current;

      if (avatarRoot && morphMeshes.length > 0) {
        // 1. Natural blinking (~every 3.8s, resting eyelid baseline 0.12 for realism)
        const blinkCycle = t % 3.8;
        let blink = 0.1;
        if (blinkCycle > 3.52 && blinkCycle < 3.71) {
          blink = 0.1 + Math.sin(((blinkCycle - 3.52) / 0.19) * Math.PI) * 0.9;
        }
        setMorph('eyeBlinkLeft', blink, 0.55);
        setMorph('eyeBlinkRight', blink, 0.55);

        // 2. Gentle chest breathing
        if (bones.Spine1 && baseBoneRot.Spine1) {
          bones.Spine1.rotation.x = baseBoneRot.Spine1.x + Math.sin(t * 1.4) * 0.013;
        }
        if (bones.Spine2 && baseBoneRot.Spine2) {
          bones.Spine2.rotation.x = baseBoneRot.Spine2.x + Math.sin(t * 1.4 + 0.3) * 0.01;
        }

        // 3. Facial & head animation by interview state
        if (st === 'speaking') {
          const syllable =
            0.38 +
            0.3 * Math.sin(t * 11.4) +
            0.24 * Math.sin(t * 17.8 + 1.1) +
            0.14 * Math.cos(t * 6.9);
          const openAmt = Math.max(0.06, Math.min(0.72, syllable * 0.68));

          setMorph('jawOpen', openAmt * 0.48, 0.38);
          setMorph('mouthOpen', openAmt * 0.42, 0.38);

          const phase = (t * 5.4) % visemeNames.length;
          const activeIdx = Math.floor(phase);
          const nextIdx = (activeIdx + 1) % visemeNames.length;
          const blend = phase - activeIdx;

          visemeNames.forEach((vName, idx) => {
            let weight = 0;
            if (idx === activeIdx) weight = (1 - blend) * openAmt * 0.72;
            else if (idx === nextIdx) weight = blend * openAmt * 0.72;
            setMorph(vName, weight, 0.36);
          });

          setMorph('mouthSmileLeft', 0.22, 0.12);
          setMorph('mouthSmileRight', 0.22, 0.12);
          setMorph('cheekSquintLeft', 0.12, 0.12);
          setMorph('cheekSquintRight', 0.12, 0.12);
          setMorph('browInnerUp', Math.max(0, Math.sin(t * 2.2)) * 0.22, 0.14);
          setMorph('browOuterUpLeft', Math.max(0, Math.sin(t * 1.7)) * 0.14, 0.12);
          setMorph('browOuterUpRight', Math.max(0, Math.sin(t * 1.7)) * 0.14, 0.12);

          if (bones.Head && baseBoneRot.Head) {
            bones.Head.rotation.y = THREE.MathUtils.lerp(
              bones.Head.rotation.y,
              baseBoneRot.Head.y + Math.sin(t * 1.25) * 0.065,
              0.08
            );
            bones.Head.rotation.x = THREE.MathUtils.lerp(
              bones.Head.rotation.x,
              baseBoneRot.Head.x + Math.sin(t * 2.0) * 0.038 - 0.01,
              0.08
            );
            bones.Head.rotation.z = THREE.MathUtils.lerp(
              bones.Head.rotation.z,
              baseBoneRot.Head.z + Math.sin(t * 0.9) * 0.028,
              0.06
            );
          }
          if (bones.Neck && baseBoneRot.Neck) {
            bones.Neck.rotation.y = THREE.MathUtils.lerp(
              bones.Neck.rotation.y,
              baseBoneRot.Neck.y + Math.sin(t * 1.05) * 0.025,
              0.06
            );
          }
        } else if (st === 'listening') {
          setMorph('jawOpen', 0, 0.28);
          setMorph('mouthOpen', 0, 0.28);
          visemeNames.forEach((vName) => setMorph(vName, 0, 0.28));

          setMorph('mouthSmileLeft', 0.26, 0.08);
          setMorph('mouthSmileRight', 0.26, 0.08);
          setMorph('cheekSquintLeft', 0.12, 0.08);
          setMorph('cheekSquintRight', 0.12, 0.08);
          setMorph('browInnerUp', 0.06, 0.08);
          setMorph('browOuterUpLeft', 0.05, 0.08);
          setMorph('browOuterUpRight', 0.05, 0.08);

          const nod = Math.max(0, Math.sin(t * 2.0)) * 0.048;
          if (bones.Head && baseBoneRot.Head) {
            bones.Head.rotation.x = THREE.MathUtils.lerp(
              bones.Head.rotation.x,
              baseBoneRot.Head.x + nod + 0.01,
              0.08
            );
            bones.Head.rotation.y = THREE.MathUtils.lerp(
              bones.Head.rotation.y,
              baseBoneRot.Head.y + Math.sin(t * 0.55) * 0.032,
              0.05
            );
            bones.Head.rotation.z = THREE.MathUtils.lerp(
              bones.Head.rotation.z,
              baseBoneRot.Head.z + 0.028,
              0.05
            );
          }
        } else if (st === 'thinking') {
          setMorph('jawOpen', 0, 0.25);
          setMorph('mouthOpen', 0, 0.25);
          visemeNames.forEach((vName) => setMorph(vName, 0, 0.25));
          setMorph('mouthSmileLeft', 0.1, 0.08);
          setMorph('mouthSmileRight', 0.1, 0.08);
          setMorph('browInnerUp', 0.18, 0.08);

          if (bones.Head && baseBoneRot.Head) {
            bones.Head.rotation.y = THREE.MathUtils.lerp(
              bones.Head.rotation.y,
              baseBoneRot.Head.y + 0.075,
              0.05
            );
            bones.Head.rotation.x = THREE.MathUtils.lerp(
              bones.Head.rotation.x,
              baseBoneRot.Head.x - 0.03,
              0.05
            );
          }
        } else {
          setMorph('jawOpen', 0, 0.25);
          setMorph('mouthOpen', 0, 0.25);
          visemeNames.forEach((vName) => setMorph(vName, 0, 0.25));
          setMorph('mouthSmileLeft', 0.2, 0.08);
          setMorph('mouthSmileRight', 0.2, 0.08);

          if (bones.Head && baseBoneRot.Head) {
            bones.Head.rotation.y = THREE.MathUtils.lerp(
              bones.Head.rotation.y,
              baseBoneRot.Head.y + Math.sin(t * 0.45) * 0.025,
              0.05
            );
            bones.Head.rotation.x = THREE.MathUtils.lerp(
              bones.Head.rotation.x,
              baseBoneRot.Head.x + Math.sin(t * 0.65) * 0.012,
              0.05
            );
          }
        }

        // Subtle natural eye micro-saccades
        const eyeShiftY = st === 'thinking' ? 0.07 : Math.sin(t * 0.85) * 0.016;
        const eyeShiftX = st === 'thinking' ? -0.04 : Math.sin(t * 0.55) * 0.01;
        if (bones.LeftEye && baseBoneRot.LeftEye) {
          bones.LeftEye.rotation.y = baseBoneRot.LeftEye.y + eyeShiftY;
          bones.LeftEye.rotation.x = baseBoneRot.LeftEye.x + eyeShiftX;
        }
        if (bones.RightEye && baseBoneRot.RightEye) {
          bones.RightEye.rotation.y = baseBoneRot.RightEye.y + eyeShiftY;
          bones.RightEye.rotation.x = baseBoneRot.RightEye.x + eyeShiftX;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      pmrem.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [customPhotoUrl]);

  if (customPhotoUrl) {
    return (
      <div className="w-full h-full relative overflow-hidden bg-[#161920] flex items-center justify-center">
        <img
          src={customPhotoUrl}
          alt="Interviewer"
          className={`w-full h-full object-cover transition-transform duration-500 ${
            status === 'speaking' ? 'scale-[1.03]' : 'scale-100'
          }`}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full relative bg-[#161920]">
      <div ref={mountRef} className="w-full h-full" />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#161920] text-[11px] text-white/55 tracking-wide">
          Preparing 3D interviewer...
        </div>
      )}
    </div>
  );
}
