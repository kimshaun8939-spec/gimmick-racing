// 빛 입자: 길과 공기에서 빨려 온 수천 개의 빛 알갱이가 차 윤곽을 촘촘히 덮음. 쓰면 알갱이가 앞코부터 떨어져 나가 뒤로 쏟아지는 혜성 꼬리가 됨
import * as THREE from 'three';
import { NOISE, BLEND, Trails, V } from './fxKit.js';
import { COLORS, colorGLSL, SKID } from './fxStyle.js';
import { skids } from './fxPlasma.js';

const N0 = 5200;
export const motes = {
  id: 'motes', name: '빛 입자', line: '수천 개의 빛 알갱이가 차에 모이고, 쓰면 혜성 꼬리로 쏟아져요.',
  style: (car) => ({ id: 'motes-' + car, ecol: colorGLSL(car), pal: COLORS[car].pal,
    body: `vec3 col=ecol(uLv,vEn);e+=fill*col*rim*(.08+.12*uLv)+col*uFlash*(.2+rim);e+=uBurn*col*rim*.25*step(vEn.z,mix(-2.9,2.9,uLeft));`,
    draw: { grain: 0, tail: '.75', w: (g, R) => 0.1 + 0.14 * R(),
      wob: 'float an=u*5.+r*40.;p+=vec3(sin(an),cos(an*.9)*.6,0.)*f*(1.-.5*u)*.3;',
      // 띠 하나에 알갱이 여러 개
      frag: 'vec2 c=vec2(vU.x*22.,vU.y*2.5),i=floor(c),o=vec2(eh(vec3(i,vS.x*91.)),eh(vec3(i.yx,vS.x*57.)))*.6+.2;float d=length((fract(c)-o)*vec2(1.,1.15)),z=.16+.22*eh(vec3(i,3.+vS.x*13.)),b=smoothstep(z,z*.2,d)*step(.35,eh(vec3(i,vS.x*31.+7.)))*(1.-.6*vU.x)*(1.-smoothstep(.75,1.,r));gl_FragColor=vec4((col*b*1.5+HOT*b*b*(.5+.5*vP))*vL,b*.7*vL);',
      to: (p, s, R) => p.set(s * (0.8 + 0.12 * R()), 0.35 + 0.55 * R(), -2.2 + 3 * R()) },
    mark: 'vec2 c=q*5.,i=floor(c);float d=length(fract(c)-.5-.3*(vec2(eh(vec3(i,seed)),eh(vec3(i,seed+3.)))-.5)),R=.8+3.2*K,l=length(q*vec2(1.25,.8));v=smoothstep(.34,.1,d)*smoothstep(R,R*.5,l)*smoothstep(R*.1,R*.6,l)*1.6*step(.3,eh(vec3(i,seed+8.)));' }),
  Fx: class {
    constructor(scene, root, g, U, car, st, lite) {
      const N = lite ? 760 : N0, big = lite ? 'mix(1.15,2.4,smoothstep(10.,40.,-a.z))' : '1.';
      // 겉면 넓이에 고르게 뿌림
      const P = g.attributes.position, I = g.index.array, a = V(), b = V(), c = V(), n = V(), cum = [], R = Math.random; let sum = 0; const tri = (t) => { a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]); };
      for (let t = 0; t < I.length; t += 3) { tri(t); const y = (a.y + b.y + c.y) / 3; n.subVectors(b, a).cross(c.clone().sub(a)); sum += y < 0.16 ? 0 : n.length(); cum.push(sum); }
      const H = new Float32Array(N * 3), M = new Float32Array(N * 3), S = new Float32Array(N * 3), z0 = P.getZ(0), L = P.getZ(P.count - 1) - z0;
      for (let i = 0; i < N; i++) { const x = R() * sum; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; } tri(lo * 3); let p = R(), q = R(); if (p + q > 1) { p = 1 - p; q = 1 - q; } n.subVectors(b, a).cross(c.clone().sub(a)).normalize(); const h = a.clone().addScaledVector(b.clone().sub(a), p).addScaledVector(c.clone().sub(a), q); if (n.x * h.x + n.y * (h.y - 0.5) < 0) n.negate(); h.toArray(H, i * 3); n.toArray(M, i * 3); S.set([Math.min(1, Math.max(0.01, 0.72 * (h.z - z0) / L + 0.28 * R())), R(), R()], i * 3); }
      const q = new THREE.BufferGeometry(), x4 = (A) => { const B = new Float32Array(N * 12); for (let i = 0; i < N * 12; i++) B[i] = A[Math.floor(i / 12) * 3 + i % 3]; return new THREE.BufferAttribute(B, 3); }, W = new Float32Array(N * 8), J = new Uint32Array(N * 6); for (let i = 0; i < N; i++) { W.set([-1, -1, 1, -1, -1, 1, 1, 1], i * 8); const o = i * 4; J.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], i * 6); }
      q.setAttribute('position', x4(H)); q.setAttribute('aN', x4(M)); q.setAttribute('aS', x4(S)); q.setAttribute('aU', new THREE.BufferAttribute(W, 2)); q.setIndex(new THREE.BufferAttribute(J, 1)); const px = { value: 500 };
      this.m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uPx: px }, vertexShader: `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying vec3 vC;varying float vA,vH;uniform float uPx;uniform float uLen;uniform vec2 uPath;${NOISE}${st.ecol}
        void main(){float k=aS.x;vec3 p=position;float z=.016+.022*aS.y*aS.y,al=0.,hot=0.,st=0.;
          if(uBurn<.03||k<uLeft*.8-.12){float on=smoothstep(k-.05,k+.02,uE*1.06),near=1.-on;float w=en(position*2.4+vec3(0.,0.,uT*2.2)),wave=pow(.5+.5*sin(position.z*2.2+uT*(4.+4.*uFull)+aS.z),6.);
            p+=aN*(.015+.07*w*w*(.5+.25*uLv)+near*near*1.1)+vec3(0.,0.,-near*.7)+(vec3(aS.y,aS.z,fract(aS.y*7.))-.5)*.05*sin(uT*5.+aS.z*40.);al=smoothstep(0.,.5,on)*(.45+.3*w+wave*(.3+.5*uFull))*step(aS.z,${lite ? '.5+.5*uLv' : '.28+.17*uLv'});z*=.75+.2*uLv+.35*wave;hot=wave*(.3+.3*uLv)+.12*uLv;}
          else{float q=fract(uT*(1.15+.75*aS.y)+aS.z*7.),s=13.*uLen*pow(q,1.5)*(.55+.45*aS.y),sq=smoothstep(0.,2.2,s);p.x*=mix(1.,.5+.07*s,sq);p.y=mix(p.y,.55+(p.y-.55)*(.55+.05*s),sq);p.z=mix(p.z,-2.2+(p.z+2.2)*.55,sq)-s;
            float ph=aS.z*6.28+s*.5-uT*5.;p.x+=sin(ph)*.16*sq-uPath.x*s+uPath.y*s*s*.5;p.y=max(.08,p.y+cos(ph*1.2)*.1*sq);al=uBurn*pow(1.-q,.7)*smoothstep(0.,.05,q)*1.3;z*=1.9-.5*q;st=.12+.5*q;hot=(1.-q)*.8;}
          vec4 a=modelViewMatrix*vec4(p,1.);al*=smoothstep(1.,2.6,-a.z);z*=${big};float s=z*uPx*2./max(.5,-a.z);vA=al*min(1.,s*.5);vH=hot;vC=ecol(uLv,vec3(aS.y*6.,aS.z*6.,position.z));vec2 d=vec2(0.,1.);if(st>0.){vec4 b=modelViewMatrix*vec4(p-vec3(uPath.x*.5,0.,.5),1.);d=normalize(b.xy/b.z*-1.-a.xy/a.z*-1.+1e-5);}float h=max(z,1.1*-a.z/uPx);a.z+=.03;a.xy+=vec2(d.y,-d.x)*aU.x*h;if(st>0.)a.xyz+=(modelViewMatrix*vec4(-uPath.x,0.,-1.,0.)).xyz*aU.y*(h+st);else a.y+=aU.y*h;vU=aU;gl_Position=projectionMatrix*a;if(al<.01)gl_Position=vec4(2.,2.,2.,1.);}`,
        fragmentShader: 'varying vec2 vU;varying vec3 vC;varying float vA,vH;void main(){float r=length(vU);if(r>1.)discard;float b=pow(1.-r,1.4),c=smoothstep(.5,.0,r);gl_FragColor=vec4((vC*b*1.5+HOT*c*vH)*vA,b*.75*vA);}'.replace('void main', st.ecol.match(/const vec3 HOT.*/)[0] + '\nvoid main') }));
      this.m.onBeforeRender = (r, sc, cam) => { px.value = (r.getRenderTarget()?.height || r.domElement.height) * cam.projectionMatrix.elements[5] / 2; }; this.m.frustumCulled = false; this.m.renderOrder = 6; root.add(this.m); if (!lite) this.skid = new Trails(scene, 2, 60, 1.1, U, SKID(car)); this.p = V();
    }
    update(S, dt) { this.m.visible = S.warm || S.E > 0.02 || S.b > 0.02; if (this.skid) skids(this, S, dt, 0.7); }
  },
};
