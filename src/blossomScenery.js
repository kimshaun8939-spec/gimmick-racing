import * as THREE from 'three';
import { sky, buildGround, river } from './blossomWorld.js';
import { buildings, bridges, streets } from './blossomCity.js';
import { trees, petals, fallenPetals, boats } from './blossomGarden.js';
import { park } from './blossomPark.js';
import { visitors } from './blossomVisitors.js';

export function buildScenery(track, scene) {
  sky(scene);
  const root=new THREE.Group();
  root.name='Blossom riverside park and city';
  scene.add(root);
  const clock={ value:0 };
  const { terrain, bankAt }=buildGround(track,root);
  river(root,track,terrain,bankAt,clock);
  buildings(root,track,terrain);
  bridges(root,track);
  streets(root,track,terrain);
  const parkRoutes=park(root,terrain,bankAt);
  const floweringTrees=trees(root,track,terrain,bankAt);
  fallenPetals(root,floweringTrees,terrain);
  petals(root,floweringTrees,clock);
  const moveBoats=boats(root,track);
  const moveVisitors=visitors(root,terrain,bankAt,parkRoutes);
  const animate=t=>{clock.value=t;moveBoats(t);moveVisitors(t);};
  animate(0);
  return { colliders:[], collideCar(){}, addCollider(){}, collidersNear:()=>[], animate };
}
