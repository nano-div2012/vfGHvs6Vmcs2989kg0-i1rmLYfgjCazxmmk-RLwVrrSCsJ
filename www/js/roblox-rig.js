import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkeleton } from 'https://esm.sh/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';

const rigLoader = new GLTFLoader();
const objLoader = new OBJLoader();
const fbxLoader = new FBXLoader();
let rigPromise;
let r15RigPromise;

export function loadNoobRig() {
  if (!rigPromise) {
    const assetRoot = new URL('../images/Models/RobloxR6/', import.meta.url);
    fbxLoader.setResourcePath(new URL('textures/', assetRoot).href);
    rigPromise = fbxLoader.loadAsync(new URL('source/r6_rigged.fbx', assetRoot).href).then((model) => {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    bounds.getSize(size);
    const height = Math.max(size.y, 0.01);
    model.scale.setScalar(4 / height);
    model.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const scaledBounds = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBounds.getCenter(scaledCenter);
    model.position.set(-scaledCenter.x, -scaledBounds.min.y, -scaledCenter.z);
    model.updateMatrixWorld(true);
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const geometry = node.geometry;
      const positions = geometry?.getAttribute('position');
      if (!positions) return;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const height = Math.max(box.max.y - box.min.y, 0.001);
      const width = Math.max(box.max.x - box.min.x, 0.001);
      const index = geometry.getIndex();
      const vertexCount = index ? index.count : positions.count;
      geometry.clearGroups();
      let activeMaterial = -1;
      let groupStart = 0;
      for (let offset = 0; offset < vertexCount; offset += 3) {
        let y = 0;
        let x = 0;
        for (let corner = 0; corner < 3; corner += 1) {
          const vertex = index ? index.getX(offset + corner) : offset + corner;
          y += positions.getY(vertex);
          x += positions.getX(vertex);
        }
        const relativeY = (y / 3 - box.min.y) / height;
        const relativeX = Math.abs((x / 3 - (box.min.x + box.max.x) / 2) / width);
        const materialIndex = relativeY < 0.36 ? 0 : relativeY < 0.76 && relativeX < 0.29 ? 1 : 2;
        if (activeMaterial < 0) { activeMaterial = materialIndex; groupStart = offset; }
        else if (materialIndex !== activeMaterial) {
          geometry.addGroup(groupStart, offset - groupStart, activeMaterial);
          groupStart = offset;
          activeMaterial = materialIndex;
        }
      }
      if (activeMaterial >= 0) geometry.addGroup(groupStart, vertexCount - groupStart, activeMaterial);
      node.material = [0x68a846, 0x1476b8, 0xf6d743].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0 }));
    });
    const head = model.getObjectByName('Head') || model.getObjectByName('head');
    const rig = new THREE.Group();
    rig.add(model);
    const faceTexture = new THREE.TextureLoader().load(new URL('../images/Models/RobloxR6/textures/face-transparent.png', import.meta.url).href);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.78),
      new THREE.MeshBasicMaterial({ map: faceTexture, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, toneMapped: false, depthWrite: false })
    );
    face.position.set(0, 3.55, -0.7);
    face.rotation.y = Math.PI;
    rig.add(face);
    rig.animations = model.animations || [];
    return rig;
    });
  }
  return rigPromise.then((model) => {
    const clone = cloneSkeleton(model);
    clone.animations = model.animations || [];
    return clone;
  });
}

export function cloneAvatarRig(model) {
  const clone = cloneSkeleton(model);
  clone.animations = model.animations || [];
  return clone;
}

export function loadR15Rig() {
  if (!r15RigPromise) r15RigPromise = Promise.all([
    objLoader.loadAsync(new URL('../images/Models/RobloxR15/RobloxR15Rigged.obj', import.meta.url).href),
    new THREE.TextureLoader().loadAsync(new URL('../images/Models/RobloxR6/textures/face-transparent.png', import.meta.url).href)
  ]).then(([model, faceTexture]) => {
    const size = new THREE.Vector3();
    const bounds = new THREE.Box3().setFromObject(model);
    bounds.getSize(size);
    const scale = 4 / Math.max(size.y, 0.01);
    model.position.set(0, 0, 0);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const scaledBounds = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBounds.getCenter(scaledCenter);
    model.position.set(-scaledCenter.x, -scaledBounds.min.y, -scaledCenter.z);
    model.updateMatrixWorld(true);

    const colors = {
      Head: 0xf6d743,
      LeftHand: 0xf6d743,
      RightHand: 0xf6d743,
      LeftLowerArm: 0xf6d743,
      RightLowerArm: 0xf6d743,
      LeftUpperArm: 0xf6d743,
      RightUpperArm: 0xf6d743,
      LowerTorso: 0x1476b8,
      UpperTorso: 0x1476b8,
      LeftFoot: 0x4f8d43,
      RightFoot: 0x4f8d43,
      LeftLowerLeg: 0x78b951,
      RightLowerLeg: 0x78b951,
      LeftUpperLeg: 0x78b951,
      RightUpperLeg: 0x78b951
    };
    model.traverse((node) => {
      if (!node.isMesh) return;
      let part = node;
      while (part && !Object.prototype.hasOwnProperty.call(colors, part.name)) part = part.parent;
      node.material = new THREE.MeshStandardMaterial({
        color: colors[part?.name] || 0xf6d743,
        roughness: 0.8,
        metalness: 0
      });
      node.castShadow = true;
      node.receiveShadow = true;
    });

    const rig = new THREE.Group();
    rig.add(model);
    const head = model.getObjectByName('Head');
    if (head) {
      const headBounds = new THREE.Box3().setFromObject(head);
      const headSize = new THREE.Vector3();
      const headCenter = new THREE.Vector3();
      headBounds.getSize(headSize);
      headBounds.getCenter(headCenter);
      faceTexture.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(0.45, headSize.x * 0.88), Math.max(0.45, headSize.y * 0.88)),
        new THREE.MeshBasicMaterial({ map: faceTexture, transparent: true, alphaTest: 0.02, toneMapped: false, depthWrite: false })
      );
      face.position.set(headCenter.x, headCenter.y, headBounds.min.z - 0.01);
      face.rotation.y = Math.PI;
      rig.add(face);
    }
    return rig;
  });
  return r15RigPromise.then((model) => cloneAvatarRig(model));
}

export { THREE };
