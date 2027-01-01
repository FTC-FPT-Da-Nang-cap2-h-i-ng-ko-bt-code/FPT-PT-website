// FIRST BIOBUZZ TU15, 10.5 and G410/G421. All distances are metres.
(function(root){
  function overlap(r,zone,shape){
    const [x0,x1,y0,y1]=zone,c=Math.cos(r.th),s=Math.sin(r.th);
    const front=r.arm<.5?shape.nose:shape.hl;
    function rect(start,end,w){
      const mid=(start+end)/2, h=(end-start)/2;
      const x=r.x+c*mid-(x0+x1)/2,y=r.y+s*mid-(y0+y1)/2;
      const u=(x1-x0)/2,v=(y1-y0)/2;
      return Math.abs(x)<=u+h*Math.abs(c)+w*Math.abs(s)&&
        Math.abs(y)<=v+h*Math.abs(s)+w*Math.abs(c)&&
        Math.abs(x*c+y*s)<=h+u*Math.abs(c)+v*Math.abs(s)&&
        Math.abs(y*c-x*s)<=w+u*Math.abs(s)+v*Math.abs(c);
    }
    return rect(-shape.hl,shape.hl,shape.hw)||(front>shape.hl&&rect(shape.hl,front,.15));
  }
  function garden(b,side){
    const m=side==='B'?1:-1,x=m*b.x,y=m*b.y;
    return Math.hypot(Math.max(1.2108-x,0,x-1.795),Math.max(1.7442-y,0,y-1.795))<=b.r;
  }
  function inFlower(b,f){
    const radial=Math.max(0,Math.hypot(b.x-f.x,b.y-f.y)-.0508);
    return Math.hypot(radial,Math.max(0,.116-b.z,b.z-.546))<=b.r;
  }
  function field(balls,flowers){
    const score={R:{garden:0,flower:0,bottom:0},B:{garden:0,flower:0,bottom:0}};
    for(const side of ['R','B'])score[side].garden=balls.filter(b=>garden(b,side)).length;
    const color=b=>b.k===1?'R':'B';
    for(const f of flowers){
      const inside=balls.filter(b=>inFlower(b,f)).sort((a,b)=>a.z-b.z);
      const nectar=inside.filter(b=>b.k);
      if(!nectar.length)continue;
      score[color(nectar[0])].bottom+=5;
      score[color(nectar.at(-1))].flower+=inside.length*2;
    }
    return score;
  }
  function pins(warn=()=>{}){
    const pairs=[];
    return function(a,b,contact,dt){
      let p=pairs.find(q=>q.a===a&&q.b===b);
      if(!p&&!contact)return false;
      if(!p){
        p={a,b,ax:a.x,ay:a.y,bx:b.x,by:b.y,time:0,count:0,away:0,travel:0};
        pairs.push(p);
      }
      function reset(){pairs.splice(pairs.indexOf(p),1);return false}
      if(contact===-1)return reset();
      const distance=Math.hypot(a.x-b.x,a.y-b.y);
      const extent=r=>Math.abs(Math.cos(r.th)*((a.x-b.x)/distance)+Math.sin(r.th)*((a.y-b.y)/distance))*.18+
        Math.abs(Math.sin(r.th)*((a.x-b.x)/distance)-Math.cos(r.th)*((a.y-b.y)/distance))*.174;
      p.away=distance-extent(a)-extent(b)>=.6096?p.away+dt:0;
      p.travelA=Math.hypot(a.x-p.ax,a.y-p.ay)>=.6096?(p.travelA||0)+dt:0;
      p.travelB=Math.hypot(b.x-p.bx,b.y-p.by)>=.6096?(p.travelB||0)+dt:0;
      p.travel=Math.max(p.travelA,p.travelB);
      if(p.away>3||p.travel>3)return reset();
      if(p.away||p.travel||!contact)return false;
      const before=p.time;
      p.time+=dt;
      const warning=3*p.count+2;
      if(before<warning && p.time>=warning)warn(a.al);
      if(p.time>3*(p.count+1)+1e-8){p.count++;return true}
      return false;
    };
  }
  root.BioRules={overlap,garden,field,inFlower,pins};
})(globalThis);
