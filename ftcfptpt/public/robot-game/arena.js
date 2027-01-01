'use strict';
// Geometry outside the 3.66 m field is visual only. Local +Y faces the stands.
window.buildArena = function(scene,X,lin){
  const hall=new X.Group();
  hall.name='FPT Đà Nẵng • BIOBUZZ';
  scene.add(hall);
  const blocks=[], seatColors=['#31496d','#405e87','#587597','#203659'];
  const navy='#101c30', steel='#536984', white='#d5efff', orange='#ff7829';
  let side=0;
  function position(o,x,y,z){
    const a=side*Math.PI/2;
    o.rotation.z=a;
    o.position.set(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z);
  }
  function block(x,y,z,w,d,h,color){
    const o=new X.Object3D();
    position(o,x,y,z);o.scale.set(w,d,h);o.updateMatrix();
    blocks.push([o.matrix,lin(color)]);
  }
  // Printed ribbon panel. Canvas textures are shared by opposite stands.
  const signs=new Map();
  function sign(y,z,w,h,text,color){
    if(!signs.has(text)){
      const c=document.createElement('canvas');c.width=2048;c.height=256;
      const g=c.getContext('2d');
      g.fillStyle='#0b172b';g.fillRect(0,0,2048,256);
      g.fillStyle=color;g.fillRect(0,244,2048,12);
      for(let i=0;i<6;i++){
        g.fillStyle=i%2?color:'#314562';
        for(const x of [i*44,1840+i*44]){
          g.beginPath();g.moveTo(x,0);g.lineTo(x+26,0);g.lineTo(x-60,244);g.lineTo(x-86,244);g.fill();
        }
      }
      g.font='900 133px Arial';g.textAlign='center';g.fillStyle='#f4f9ff';
      g.fillText(text,1024,169,1420);
      const map=new X.CanvasTexture(c);map.encoding=X.sRGBEncoding;map.anisotropy=4;
      signs.set(text,new X.MeshBasicMaterial({map}));
    }
    const m=new X.Mesh(new X.PlaneGeometry(w,h),signs.get(text));
    position(m,0,y,z);m.rotateX(Math.PI/2);hall.add(m);
  }
  const floor=new X.Mesh(new X.PlaneGeometry(18,18),new X.MeshStandardMaterial({color:lin('#354357'),roughness:.92}));
  floor.receiveShadow=true;floor.position.z=-.017;hall.add(floor);
  for(let i=-8;i<=8;i++){
    block(i,0,-.015,.008,17,.002,'#293749');
    block(0,i,-.015,17,.008,.002,'#293749');
  }
  for(side=0;side<4;side++){
    const drivers=side%2,accent=drivers?(side===1?'#f34a50':'#298aff'):orange;
    block(0,1.91,-.009,3.85,.14,.012,navy);
    block(0,1.987,-.01,4,.026,.008,accent);
    block(0,2.71,-.01,4.1,.025,.008,accent);
    for(let i=-8;i<=8;i++)block(i*.22,2.04,-.01,.105,.026,.01,'#a3b4c6');
    if(drivers){
      for(const x of [-.94,.94]){
        block(x,2.36,-.01,1.77,.54,.009,side===1?'#763140':'#214e86');
        block(x,2.36,-.004,.024,.4,.004,accent);
      }
    }
    // Keep the orbit, chase and driver camera paths clear.
    block(0,3.98,.31,7.96,.15,.64,navy);
    block(0,3.98,.65,7.96,.17,.036,steel);
    sign(3.895,.335,4.4,.55,drivers?(side===1?'RED  /  ĐỎ':'BLUE  /  XANH'):'23321   FPT ĐÀ NẴNG',accent);
    for(const x of [-3,3])block(x,3.89,.35,1.45,.025,.075,accent);
    for(let row=0;row<5;row++){
      const y=4.42+row*.64,z=.32+row*.35;
      block(0,y,z/2,2*y,.65,z,'#25364f');
      block(0,y-.314,z,2*y,.024,.032,steel);
      for(let i=-10;i<=10;i++){
        const x=i*.54;
        if(i===0 || Math.abs(i)===6 || Math.abs(x)>y-.36)continue;
        const color=seatColors[(i+row*3+12)%4];
        block(x,y,z+.18,.45,.4,.09,color);
        block(x,y+.18,z+.36,.45,.08,.36,color);
        block(x,y,z+.08,.22,.16,.16,navy);
      }
      for(const x of [-3.24,0,3.24])block(x,y-.22,z+.012,.48,.055,.022,'#a3bad0');
    }
    block(0,7.72,3.2,15.5,.16,6.5,navy);
    for(let j=-7;j<=7;j++){
      block(j,7.58,3.48,.055,.2,5.5,steel);
      block(j,7.46,4.55,.82,.04,.075,white);
    }
    sign(7.28,3.36,7.4,.93,'BIOBUZZ   /   ARENA 01',accent);
    for(const x of [-5,5]){
      block(x,7.35,3.36,1.7,.09,.94,accent);
      for(let i=-1;i<=1;i++) block(x+.38*i,7.29,3.36,.11,.025,.94,navy);
    }
    for(const x of [-4,0,4]){
      block(x,4.4,5.7,3.9,.29,.14,steel);
      block(x,4.4,5.61,3.52,.23,.05,white);
    }
  }
  block(0,0,7,16,16,.15,navy);
  const batch=new X.InstancedMesh(new X.BoxGeometry(),new X.MeshLambertMaterial(),blocks.length);
  blocks.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)});
  batch.frustumCulled=false;hall.add(batch);
};
