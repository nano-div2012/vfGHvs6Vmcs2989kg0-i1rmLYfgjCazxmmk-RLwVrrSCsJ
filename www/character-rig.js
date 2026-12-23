import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { BODY_PARTS, DEFAULT_AVATAR, normalizeAvatar, prepareAvatarModel, captureAvatarHatAnchor, applyAvatarAppearance } from './avatar-appearance.js';
import { buildCharacterColliderTemplate, canonicalBodyPartName } from './collision.js';

const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const euler = new THREE.Euler();

export function prepareCharacterTemplate(model) {
  prepareAvatarModel(model);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const factor = 5.1 / bounds.getSize(new THREE.Vector3()).y;
  model.scale.setScalar(factor);
  model.position.set(-center.x * factor, -bounds.min.y * factor, -center.z * factor);
  model.updateMatrixWorld(true);
  captureAvatarHatAnchor(model);
  return model;
}

export function characterPartSpecs(template) {
  const collider = buildCharacterColliderTemplate(template);
  let mesh;
  template.traverse(object => { if (object.isSkinnedMesh) mesh = object; });
  return BODY_PARTS.map(name => {
    const entry = collider.find(item => item.name === name);
    const bone = mesh.skeleton.bones.find(item => canonicalBodyPartName(item.name) === name);
    const localCenter = entry.min.clone().add(entry.max).multiplyScalar(0.5);
    const center = localCenter.clone().applyMatrix4(bone.matrixWorld);
    const size = entry.max.clone().sub(entry.min);
    bone.getWorldScale(scale);
    size.multiply(scale);
    return { name, center: center.toArray(), localCenter: localCenter.toArray(), size: size.toArray().map(value => Math.max(0.2, value)) };
  });
}

export function createCharacterParts(template, modelId, origin, avatar) {
  const specs = characterPartSpecs(template);
  const appearance = normalizeAvatar(avatar);
  return specs.map(spec => ({
    id: crypto.randomUUID(), name: spec.name.replace(/_\d+$/, ''), className: 'Part',
    parentId: modelId, characterBone: spec.name,
    position: spec.center.map((value, axis) => +(value + origin[axis]).toFixed(3)),
    size: spec.size.map(value => +value.toFixed(3)), rotation: [0, 0, 0],
    color: appearance.colors[spec.name], material: 'Plastic', anchored: true, decals: []
  }));
}

export function characterAppearance(character) {
  const clothing = character.clothing || [];
  return {
    ...normalizeAvatar(character.avatar || DEFAULT_AVATAR),
    shirt: clothing.find(item => item.type === 'Shirt')?.template || null,
    pants: clothing.find(item => item.type === 'Pants')?.template || null
  };
}

export function createCharacterRig(template, animations, modelData, parts, scene) {
  const group = new THREE.Group();
  const rig = cloneSkeleton(template);
  rig.traverse(object => {
    if (!object.isMesh) return;
    object.material = Array.isArray(object.material)
      ? object.material.map(material => material.clone()) : object.material.clone();
    object.castShadow = true;
  });
  group.add(rig);
  scene.add(group);
  const specs = characterPartSpecs(template);
  let skinned;
  rig.traverse(object => { if (object.isSkinnedMesh) skinned = object; });
  const bones = new Map(skinned.skeleton.bones
    .map(bone => [canonicalBodyPartName(bone.name), bone])
    .filter(([name]) => name && BODY_PARTS.includes(name)));
  const boneDepth = bone => { let depth = 0; for (let parent = bone?.parent; parent; parent = parent.parent) depth++; return depth; };
  const orderedSpecs = [...specs].sort((a, b) => boneDepth(bones.get(a.name)) - boneDepth(bones.get(b.name)));
  const rest = new Map([...bones].map(([name, bone]) => [name, {
    position: bone.position.clone(), quaternion: bone.quaternion.clone(), scale: bone.scale.clone()
  }]));
  const mixer = new THREE.AnimationMixer(rig);
  const idle = animations?.find(clip => clip.name.includes('Idle') && !clip.name.includes('Idle2'));
  const action = idle ? mixer.clipAction(idle) : null;
  if (modelData.character.animations) action?.play();
  const instance = { group, rig, modelData, parts, specs, bones, rest, mixer, action };
  instance.refreshAppearance = () => {
    rig.userData.faceImage = modelData.character.face?.image || null;
    applyAvatarAppearance(rig, characterAppearance(modelData.character));
  };
  instance.refreshAppearance();
  instance.update = (dt = 0) => {
    const character = modelData.character;
    group.visible = !instance.hidden;
    group.position.fromArray(character.origin);
    for (const [name, bone] of bones) {
      const saved = rest.get(name);
      bone.position.copy(saved.position);
      bone.quaternion.copy(saved.quaternion);
      bone.scale.copy(saved.scale);
    }
    if (character.animations && action) {
      if (!action.isRunning()) action.play();
      mixer.update(dt);
    } else if (action?.isRunning()) {
      action.stop();
    }
    group.updateWorldMatrix(true, true);
    const animatedCenters = new Map(orderedSpecs.map(spec => [spec.name,
      new THREE.Vector3(...spec.localCenter).applyMatrix4(bones.get(spec.name).matrixWorld)]));
    for (const spec of orderedSpecs) {
      const part = parts.find(item => item.characterBone === spec.name);
      const bone = bones.get(spec.name);
      if (!part || !bone) continue;
      euler.set(...part.rotation.map(THREE.MathUtils.degToRad));
      bone.quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
      const factor = spec.size.map((value, axis) => part.size[axis] / value);
      bone.scale.multiply(new THREE.Vector3(...factor));
      bone.updateWorldMatrix(true, false);
      const desired = position.fromArray(part.position).add(animatedCenters.get(spec.name))
        .sub(new THREE.Vector3(...spec.center).add(group.position));
      const current = new THREE.Vector3(...spec.localCenter).applyMatrix4(bone.matrixWorld);
      const delta = desired.sub(current);
      bone.parent.getWorldQuaternion(rotation).invert();
      bone.parent.getWorldScale(scale);
      delta.applyQuaternion(rotation).divide(scale);
      bone.position.add(delta);
      bone.updateWorldMatrix(true, true);
    }
    group.updateWorldMatrix(true, true);
  };
  instance.update(0);
  return instance;
}

export function removeCharacterRig(instance, scene) {
  if (!instance) return;
  scene.remove(instance.group);
  instance.mixer.stopAllAction();
  instance.rig.traverse(object => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
  });
}
