// 플라즈마: 걸쭉한 빛의 띠가 차 모양을 타고 앞에서 뒤로 감겨 흐름. 모일수록 띠가 늘고 굵어지고 밝은 심이 생김. 쓰면 같은 띠가 차에서 벗겨져 긴 리본으로 흘러감
import * as THREE from 'three';
import { NOISE, BLEND, Trails, V } from './fxKit.js';
import { COLORS, colorGLSL, skinTex, SKID } from './fxStyle.js';

const N = 9, SEG = 72, AC = 6; // 띠 수, 길이 칸, 폭 칸
export const plasma = {
  id: 'plasma', name: '플라즈마', line: '빛의 물결이 차를 감싸 흐르고, 쓰면 긴 리본으로 풀려요.',
  style: (car) => ({ id: 'plasma-' + car, ecol: colorGLSL(car), pal: COLORS[car].pal,
    body: `vec3 col=ecol(uLv,vEn);float w=en(vEn*vec3(2.2,2.2,1.1)+vec3(0.,0.,uFlow*1.3)),b=smoothstep(.45,.62,w)*smoothstep(.85,.65,w);e+=fill*col*(b*(.12+.16*uLv)+rim*(.1+.16*uLv))+col*uFlash*(.25+rim);
      float cut=mix(-2.9,2.9,uLeft);e+=uBurn*col*(step(vEn.z,cut)*(b*.3+rim*.3)+exp(-abs(vEn.z-cut)*4.)*.5);`,
    draw: { grain: 0, tail: '.85', w: (g, R) => 0.05 + 0.09 * R(),
      wob: 'float an=u*3.+r*40.;p+=vec3(sin(an),cos(an*.8)*.6,0.)*f*(1.-.6*u)*.22;',
      frag: 'float b=pow(1.-r,1.5),c=smoothstep(.45,.0,r),tp=sin(3.14159*pow(vU.x,.45));gl_FragColor=vec4((col*b*1.25+HOT*c*c*(.15+.55*vP))*tp*vL,b*tp*.5*vL);',
      to: (p, s, R) => p.set(s * (0.8 + 0.12 * R()), 0.4 + 0.45 * R(), -2.1 + 2.6 * R()) },
    mark: 'float fi=0.;for(int i=0;i<4;i++){vec2 c=q-vec2(i<2?-.95:.95,(i==0||i==2)?-1.45:1.5);float a=atan(c.y,c.x),d=length(c),R=(.5+1.5*K)*(.55+.45*pow(.5+.5*sin(a*7.+float(i)*2.+en(vec3(a*2.,float(i),seed))*5.),2.));fi+=smoothstep(R,R*.75,d)*smoothstep(R*.15*K,R*.75,d);}v=fi;' }),
  Fx: class {
    constructor(scene, root, g, U, car, st) {
      const B = [], W = [], I = [], C = AC + 1; for (let i = 0; i < N; i++) { const o = B.length / 3; for (let j = 0; j <= SEG; j++) for (let k = 0; k <= AC; k++) { B.push(i, (i * 0.618 + 0.2) % 1, (i * 0.381 + 0.17) % 1); W.push(j / SEG, k / AC * 2 - 1); } for (let j = 0; j < SEG; j++) for (let k = 0; k < AC; k++) { const q = o + j * C + k; I.push(q, q + 1, q + C, q + C, q + 1, q + C + 1); } }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); q.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); q.setIndex(I);
      const P = g.attributes.position, L = P.getZ(P.count - 1) - P.getZ(0), map = skinTex(g);
      this.m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, map: { value: map } }, vertexShader: `attribute vec2 aU;varying vec2 vU;varying float vS,vI,vA;uniform sampler2D map;uniform vec2 uPath;${NOISE}
        const float L=${L.toFixed(3)};
        vec3 on(float s,float a){float v=clamp(1.-s/L,.035,.97);vec3 p=texture2D(map,vec2(a/6.2832,v)).xyz;vec3 n=normalize(vec3(p.x,(p.y-.45)*1.15,0.)+1e-4);return p+n*(.035+.05*sin(s*2.3-uT*3.+vI*9.)*.5+.02);}
        void main(){float id=position.x,r1=position.y,r2=position.z;vI=r1;
          // 1단계 어깨의 세 줄 → 2단계 여섯 → 3단계 아홉 줄이 차를 감쌈
          float n=mix(mix(3.,6.,smoothstep(1.3,1.7,uLv)),9.,smoothstep(2.3,2.7,uLv)),act=smoothstep(-.5,.5,n-id-.5),sl=id<.5?4.:id<1.5?1.:id<2.5?7.:id<3.5?0.:id<4.5?8.:id<5.5?2.5:id<6.5?5.5:id<7.5?3.2:4.8;
          float ac=.05+sl*.38,len=8.5*(.6+.4*r2),head=L*(1.-smoothstep(0.,.95,uE)*(.86+.14*r2));
          float a0=mix(head,L*(1.-uLeft),smoothstep(0.,.3,uBurn)),a1=L*.99+uBurn*len,s=mix(a0,a1,aU.x),sc=min(s,L-.2),far=max(0.,s-sc);vS=s;vU=aU;
          float a=ac+.2*sin(s*1.05-uT*1.5+r1*6.28)+.07*sin(s*2.3-uT*2.6+r2*9.);
          float swell=.78+.22*sin(s*1.7-uT*4.5+r1*9.),w=(.075+.03*uLv+.03*uFull+.02*uHold)*(.75+.5*r1)*swell*pow(max(0.,sin(3.14159*clamp(aU.x*.95+.025,0.,1.))),.55);
          vec3 c=on(sc,a),e=on(sc,a+aU.y*w*1.5)-c;
          // 차를 벗어난 부분: 뒤로 흐르며 넓어지고 천천히 뒤집힘
          float o=max(0.,s-L+.9),k=min(1.,o*.3),tw=k*(1.1*sin(o*.33-uT*1.3+r2*6.28)+.12*o*(r1-.5));e.xy=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*e.xy*(1.+.11*o);
          c.z-=far;c.x+=(sin(o*.42-uT*2.6+r1*6.28)*.2+c.x*.035*o)*k-uPath.x*far+uPath.y*far*far*.5;c.y+=(sin(o*.36-uT*2.2+r2*6.28)*.13-.15)*k;vec3 p=c+e;p.y=max(p.y,.1);
          vec4 m=modelViewMatrix*vec4(p,1.);vA=act*smoothstep(.03,.12,uE+uBurn)*pow(max(0.,1.-far/len),.75)*mix(1.,smoothstep(1.2,3.8,-m.z),step(.01,far));m.z+=.015;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `varying vec2 vU;varying float vS,vI,vA;${NOISE}${st.ecol}void main(){if(vA<.01)discard;float r=vU.y,a=abs(r),e=smoothstep(1.,.45,a),
          q=r+.28*(en(vec3(vS*.9+uT*-3.,vI*20.,0.))-.5),silk=en(vec3(q*5.,vS*.55+uT*-3.2,vI*30.)),fine=pow(en(vec3(q*13.,vS*.8+uT*-5.,vI*11.)),2.);
          vec3 col=ecol(uLv,vec3(vI*7.,r*.8,vS*.5));float core=smoothstep(.5,.0,abs(q)),puls=pow(.5+.5*sin(vS*1.5-uT*8.+vI*6.),6.),rim=smoothstep(.35,.8,a)*e;
          vec3 c=col*(.3+.8*silk+.5*fine+.5*rim)+HOT*core*core*(.03+.1*uLv+.22*uFull+puls*(.12+.16*uLv)+.2*uBurn);gl_FragColor=vec4(c*e*vA,e*vA*(.28+.1*uLv)*(.6+.5*silk));}` }));
      this.m.material.addEventListener('dispose', () => map.dispose()); this.m.frustumCulled = false; this.m.renderOrder = 5; root.add(this.m);
      this.skid = new Trails(scene, 2, 60, 1.2, U, SKID(car)); this.p = V();
    }
    update(S, dt) { this.m.visible = S.warm || S.E > 0.02 || S.b > 0.02; skids(this, S, dt); }
  },
};
/** 미끄러질 때 바퀴 자국 (후보들이 같이 씀) */
export function skids(f, S, dt, w = 1) {
  const v = S.view; if (S.dir <= 0.02) f.skid.cut();
  for (const s of [-1, 1]) if (S.drift > 0.02 && v.grounded !== false) f.skid.push(s > 0 ? 1 : 0, f.p.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.48).addScaledVector(S.side, s * 0.95), S.side, (0.1 + 0.07 * S.lv + 0.08 * S.hold) * w, 0.45 + 0.15 * S.lv, S.tint(S.t + s * 0.5));
  f.skid.update(dt);
}
