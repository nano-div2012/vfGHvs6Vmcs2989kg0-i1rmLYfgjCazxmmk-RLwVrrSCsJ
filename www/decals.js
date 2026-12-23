import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

const SHAPED_PARTS = new Set(['sphere', 'cylinder', 'wedge', 'cornerWedge']);

const textures = new Map();
const placements = {
  Front: [[0, 0, .502], [0, 0, 0]],
  Back: [[0, 0, -.502], [0, Math.PI, 0]],
  Left: [[-.502, 0, 0], [0, -Math.PI / 2, 0]],
  Right: [[.502, 0, 0], [0, Math.PI / 2, 0]],
  Top: [[0, .502, 0], [-Math.PI / 2, 0, 0]],
  Bottom: [[0, -.502, 0], [Math.PI / 2, 0, 0]]
};

export function clearDecals(mesh) {
  for (const child of mesh.userData.decalMeshes || []) {
    mesh.remove(child);
    child.geometry.dispose();
    child.material.dispose();
  }
  mesh.userData.decalMeshes = [];
}

export function applyDecals(mesh, part) {
  clearDecals(mesh);
  mesh.updateMatrixWorld(true);
  for (const decal of part.decals || []) {
    const id = /^lrpblxassetid:\/\/([0-9a-f-]{36})$/i.exec(decal.texture || '')?.[1]?.toLowerCase();
    const placement = placements[decal.face];
    const builtin = decal.texture === 'data:image/png;base64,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';
    if ((!id && !builtin) || !placement) continue;
    const key = builtin ? 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAALHRFWHRDcmVhdGlvbiBUaW1lAEZyaSAxNiBGZWIgMjAwNyAxMTozOTo0MCAtMDgwMFpovL0AAAAHdElNRQfXAhQUFDh713H4AAAACXBIWXMAAAsSAAALEgHS3X78AAAABGdBTUEAALGPC/xhBQAACcdJREFUeNrVW31sTlcYf6r1WWpU6LCwlpK1JbUo+8NaDRGksUaQbVmTToaKsP6DZBaJLZZ9ICYjGiySranYMixtLNVoUjaWmPge1qajZawbqxbV9j17fveee9/T677f974vT/JLeXvvOed5znm+fuctkTuSzEhwaWxHpZdL4+YyXnJ57XESz6QB8hgvu6j8IMYcxsBn0QDYleGMHJeUT2FsZCQyHkQ6mBt+il1JV4whHBwb437F+Ivxowtrd0QQAK8wzjKSHBoThpzFOM+oZ2TFWkl/ksn4j9HCyHBgvHjGCsZtRgdjWawVDCTTGW0MD2NJhGMh2H3CaCXdlb5jDIi1goGkSC5WyMWHK2MY+xhdciycgNdirVwwskoxQA2jXxhjZMl3jXFghLXkQN6PhpQpC29mjAvhXSPYXVXGAI4zhsRasWAEafWIsnDEgdVBvqsGO1V5BL5IY0nUBEHrnEWBOgqcDq3Bzrr7TqVT1wXlbzM9vYP+Upc12FmxKtZKhSLZZL+LdsUL/H0y9Qx2YsiQISIuLs74/yNGfqyVCkXgq/B7kZSUJIYPH64aoVL+HkYqZOxhNKnK5+fni927d4vExETjMxRTE6OxcDQYThQYZgrMzs4WmzZtEvHx8aoRYByckE5VcTxTXFwsGhsbxcGDB9UTgGwwLBoGmMD4iPQjGUmuNVPgkiVLREtLi/Zz6NChHqn8Uz7ev39/sWbNGtHa2iogTU1NYvLkyWr8eMtNxePlz3/kv79kvMC4zHgc4lhIgUulMWnmzJm0cOFCmjdvHhUWFsZNmzatkw3S3dzcHM96mi/16tWLevfuTTdv3qQRI0ZQamoqDR48mA4fPtzNz/UmvQM8TXoH6Kpg55GHcUSPkl52hnIaeqTAsrIybUc7OjpEXV2dWL16tRg1apRdlDeB3y9dulRUVlaKgoIC1U0QK7aTHhDRbKHjTHTDCH3kREhJKEiQm1OCfNdMgQkJCeLIkSPi1KlTmgsgIPpQut3u80GDBnkyMzOt8cPICug00W7/wtgv11jspHGwkwfIG7R+Jj16BypGlpMMbqyA2LZtm0hLS7NT2tjNIrlo/PyAcZFs4gQCohIU/cHOODsY75E3+0yUegQ0UCqjVhkcwei4H0Ng8EvqomEE5f1OqSB2CxyBnWuNYrwr5zFPxoABA8T8+fNFTk6OSE5OVlNkKDCyD9LqScbXjDdgCH8+Po3xLSNN+ewJ41fGCcY1xp+MkYwPyUuDWeWB/D1OVTCBDAaeydhizM0nibZs2UITJkyg+/fv07Vr1+jWrVvELkbHjh2j9vZ2u3GgeJuc/3fSA/tZuRH18rR0BVrMPMa/5P/YmcHKxmcRRxBY4wNNZCNwjz+MsdLT08WlS5e0wNrV1SVqa2vFnDlzfM1Zznib9JOJ2BROS64JFl5CPoKVAQ563bm5uW15eXnq542kt7aR1BX5chxtzNLSUuHxeMSZM2dESkqKdR3gC1GIwcUcJXvVzKBNxnlaTJo0ScP06dO18vXq1asiIyND9blSh+YvleOJ0aNHe65fvy727t2rKo51wb3SI5gjoKiZQQwcOFBs375dq97a2tq0Y1leXq6lPwqPCPEnuGG6TjK4bt26VSxfvvyRYoCtcn2uS4/MMGbMGFFTU2MWOwsWLFB3BT7o1DGMk0qasWDKlClG3EFkd+sCxlaQGczAlJWVpR39ixcvaimKvCmv0OF54ddWpiiqzZIqPTID1/pi586darGC4+/0vSCieA/eQALrmBJtA/TIDEhD3MCoi0IV5kadvoPss9Bu0gN1VAUTonO0a3FBfLhx57jBhwGwEag1ok6ZI8pb+T+ggfGiw3P1YJvRKFnqAMSHvGgbwEqBu8njIRU2GHNs3rxZ7Nq1S+sTlHlPkZ6poiZmYOK6oNvC/6FwcvJImsUQWmvwC0i94BgspTBqlajUBBC0lpoLTJ069R5oLWUhKFyccgPcCJ0xxga/AOVREt+5c0csXrzYWhWi4wyn9whasLNgi34iuSvr1q3zoD4HpU3eWuBNh+ZDC452HPyhp7q6Wty+fVusX79ezJ49WyxatMhKuKA4KnZLcfjielKKEoP9sakGnfDJVDmONuaMGTNERUVFN1eCDwOQJI2kF20RCwIdjjKCGvwaR9tMfX369NGO5N27d7WSmBenfaYspCYCI4CKq1YVGz9+POLNEz+Kq6gl/dYpaMEOg4yAbxeQ7kuI8oi+j6wTgPFZu3atuHDhgtYUdXZ2ivb2drFy5UprYIIRQu3U4Pe7yAeVTrqvg7jdINd4gXSCw/ocrtz8BkUo/Srp3+qAX6PmxjEfTAGKGT6CxLtBbAgaNmwYcXNEnJtp7NixxO0qNTQ0qI9flgs9SDo789DHWsAAvc54hzGDwbaM12jzx49Nlh7vogj7jHFPrhOXOiA/UKHOJS9t1y2N9Ln8t62Ax0egAXmIchNkIsrZc9KyLX52IlSgdq+WC0UXB/fCZQzYG1yV3VDnwkmaO3eu9YrNX+mLz3NJ/ypNB0UQFBPl0UmSpwIGAttSJncSxmmWg/s1jg1lpUZrg5t7agxEduT5Q4cOiX79+qnvBNP+4kQsk+MbQTE3VCP4kgRpHHR82Rbj4PT0oLezs7M9K1asEOPGjQtIb+P3eA6KG8XOvn371GdAeSeHsNZXSD8x6BeiVimC3v6U5DU5p8mO8vLyJzdu3NCorMLCQjFy5Eh1V82gCs4PxCeKHEOQ75Xnwuk04RaLSecM0ahF5as2qMRQL2g8YkZGRnd9fb2mELLFyZMnhYVA1Xafa/uH/GxrSUmJqKqq0gxRVFSkPrc/gjVh979gfExR+qod3MTM4xs3btQMcP78eTFr1qyA7oB7whMnTmikq/J5JF+7MzYGdw5pEY4TtAFOG4sHiYoyFpyeRVlUlagVkLOxw+aXJpABLNdrrpS4bgkKKqRQ0bdvX61psfTwXVJpZBn14gLRW0thlnvB5+7rMiBGfd0aIUDiONtVafDPA/S0WyBdZsZaqWAFkbeC7P27kfSj7K9lRXHUZHkv1BQYU0HRYVebIxUFc4xRFu+xvOsW2eq42O0+/B05OJSmCPeK6p1kJCkwqmLdfSiBVjrUAsT4wwunUmBUBEoeVRaN5geNTzi8PQLkb/ScpcD3yXuLjGsr3CKFy88hDnxDXoqtINbKBRJ8FdbovmrImb/rKSFv2pwUawX9iZG7jeImJCrKj+RI5d24b3RUUL39Tb6Lm3AFgRDt9TmHx3VU0GVVUeDiJhwx4kC4f3oTUCJdMMgRECJgiX4g3V+dlhGkF0DfP4sGMG6BrrixOCn48158f7nOxTmeaQEvOd6twf8H/cME2SViG7oAAAAASUVORK5CYII=' : id;
    if (!textures.has(key)) {
      const texture = new THREE.TextureLoader().load(builtin ? 'data:image/png;base64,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' : `/api/decal-assets/${id}`);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.set(key, texture);
    }
    const material = new THREE.MeshBasicMaterial({ map: textures.get(key), transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    let geometry;
    if (SHAPED_PARTS.has(part.geometryType)) {
      const projectorMatrix = mesh.matrixWorld.clone().multiply(new THREE.Matrix4().compose(
        new THREE.Vector3(...placement[0]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...placement[1])),
        new THREE.Vector3(1, 1, 1)
      ));
      const projectorPosition = new THREE.Vector3();
      const projectorRotation = new THREE.Quaternion();
      const projectorScale = new THREE.Vector3();
      projectorMatrix.decompose(projectorPosition, projectorRotation, projectorScale);
      const orientation = new THREE.Euler().setFromQuaternion(projectorRotation);
      const dimensions = ['Front', 'Back'].includes(decal.face) ? [part.size[0], part.size[1], part.size[2]]
        : ['Left', 'Right'].includes(decal.face) ? [part.size[2], part.size[1], part.size[0]]
          : [part.size[0], part.size[2], part.size[1]];
      const isCurved = ['sphere', 'cylinder'].includes(part.geometryType);
      const depth = isCurved ? dimensions[2] * 1.05
        : decal.face === 'Top' && ['wedge', 'cornerWedge'].includes(part.geometryType) ? dimensions[2] * 1.1
          : Math.max(0.12, dimensions[2] * 0.12);
      geometry = new DecalGeometry(mesh, projectorPosition, orientation, new THREE.Vector3(dimensions[0], dimensions[1], depth));
      geometry.applyMatrix4(mesh.matrixWorld.clone().invert());
    } else {
      geometry = new THREE.PlaneGeometry(1, 1);
    }
    const plane = new THREE.Mesh(geometry, material);
    if (!SHAPED_PARTS.has(part.geometryType)) {
      plane.position.fromArray(placement[0]);
      plane.rotation.set(...placement[1]);
    }
    plane.renderOrder = 1;
    mesh.add(plane);
    mesh.userData.decalMeshes.push(plane);
  }
}
