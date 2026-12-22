import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { valueText, type Entity } from "../../../../src/core/model";
import type { Exhibit, Moment, Point, Stage } from "./stage";

const { sin, cos, PI } = Math;
const circle = Math.PI * 2;
const { damp, clamp } = THREE.MathUtils;
const brass = 0xba7f36, wood = 0x834220, cream = 0xffe6bd, iron = 0x18363d, dark = 0x17262c, red = 0xd74632, teal = 0x16776c;
const read = (e: Entity | undefined, field: string) => e?.props[field] ? valueText(e.props[field]) : "";
const position = (point: Point) => new THREE.Vector3(...point);

function landscape(stage: Stage, sea: boolean) {
  const { root, scene } = stage;
  let seed = 706;
  const random = () => (seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296;
  const materials = new Map<number, THREE.MeshStandardMaterial>();
  function paint(color: number) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({
      color, metalness: color === brass ? .67 : color === iron ? .43 : .08, roughness: color === brass ? .29 : .72,
    }));
    return materials.get(color)!;
  }
  function group(parent:THREE.Object3D, at:Point) {
    const item = new THREE.Group();
    item.position.set(...at);
    parent.add(item);
    return item;
  }
  function shape(parent:THREE.Object3D, at:Point, geometry:THREE.BufferGeometry, material:number|THREE.Material) {
    const item = new THREE.Mesh(geometry, typeof material === "number" ? paint(material) : material);
    item.position.set(...at);
    item.castShadow = item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  const box = (parent:THREE.Object3D, at: Point, size: Point, material:number|THREE.Material, bevel = 0) =>
    shape(parent, at, bevel ? new RoundedBoxGeometry(...size,2,bevel) : new THREE.BoxGeometry(...size), material);
  const post = (parent:THREE.Object3D, at: Point, top:number, bottom:number, height:number, color:number, sides=32) =>
    shape(parent, at, new THREE.CylinderGeometry(top,bottom,height,sides),color);
  const oval = (parent:THREE.Object3D, at: Point, radii:Point, material:number|THREE.Material, sides=16) => {
    const item = shape(parent, at, new THREE.SphereGeometry(1,sides,sides/2),material);
    item.scale.set(...radii);
    return item;
  };
  function pipe(parent:THREE.Object3D, points:Point[], thickness:number, color:number) {
    const curve = new THREE.CatmullRomCurve3(points.map(position));
    return shape(parent,[0,0,0],new THREE.TubeGeometry(curve,points.length * 4,thickness,7,false),color);
  }
  const board = (parent:THREE.Object3D, at:Point, width:number, height:number, color=iron) => {
    const face = group(parent,at);
    box(face,[0,0,-.045],[width+.048,height+.048,.092],brass,.024);
    const canvas = document.createElement("canvas");
    canvas.width=768;
    canvas.height=Math.round(canvas.width*height/width);
    const brush=canvas.getContext("2d")!;
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=8;
    const surface = shape(face,[0,0,.006],new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map,toneMapped:false}));
    surface.castShadow=false;
    let printed = "";
    function show(label:string, information="", light=false) {
      const signature = JSON.stringify([label,information,light]);
      if (signature===printed) return;
      printed=signature;
      const {width:w,height:h}=canvas;
      brush.fillStyle=light?"#ffedc8":"#"+color.toString(16).padStart(6,"0");
      brush.fillRect(0,0,w,h);
      brush.strokeStyle=light?"#ae7740":"#e4b465";
      brush.lineWidth=4;
      brush.strokeRect(9,9,w-18,h-18);
      brush.textAlign="center";
      brush.textBaseline="middle";
      brush.fillStyle=light?"#153637":"#fff0cd";
      brush.font="bold "+Math.floor(h*(information?.39:.56))+"px Georgia";
      brush.fillText(label,w/2,h*(information?.35:.53),w*.89);
      if (information) {
        brush.font="bold "+Math.floor(h*.235)+"px sans-serif";
        brush.fillText(information,w/2,h*.74,w*.87);
      }
      map.needsUpdate=true;
    }
    return {face,show};
  };
  function many(parent:THREE.Object3D, geometry:THREE.BufferGeometry, points:{at:Point; size:Point; tilt?:Point; color:number}[]) {
    const plants=new THREE.InstancedMesh(geometry, paint(0xffffff),points.length);
    const transform=new THREE.Object3D();
    points.forEach(({at,size,tilt,color},i)=>{
      transform.position.set(...at);
      transform.rotation.set(...tilt??[0,0,0] as Point);
      transform.scale.set(...size);
      transform.updateMatrix();
      plants.setMatrixAt(i,transform.matrix);
      plants.setColorAt(i,new THREE.Color(color));
    });
    plants.receiveShadow=true;
    parent.add(plants);
    return plants;
  }
  const sky = new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false, uniforms:{sea:{value:Number(sea)}, clock:{value:0}},
    vertexShader:`varying vec3 ray;
      void main(){ray = position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 ray;
      uniform float sea, clock;
      float hash(vec2 p){return fract(sin(dot(p, vec2(17.18,51.73)))*41931.14);}
      float noise(vec2 p){
        vec2 cell=floor(p),w=fract(p);w=w*w*(3.-2.*w);
        return mix(mix(hash(cell),hash(cell+vec2(1,0)),w.x),mix(hash(cell+vec2(0,1)),hash(cell+1.),w.x),w.y);
      }
      void main(){
        vec3 d=normalize(ray);
        vec3 top=mix(vec3(.13,.5,.82),vec3(.065,.13,.27),sea);
        vec3 low=mix(vec3(1.3,1.15,.78),vec3(.96,.49,.25),sea);
        vec3 color=mix(low,top,smoothstep(.0,.56,d.y));
        float sun=dot(d,normalize(vec3(-.63,.09,-1.0)));
        color+=vec3(1.6,.8,.31)*pow(max(0.,sun),45.)+vec3(8.,6.,4.)*smoothstep(.9983,.9986,sun);
        vec2 p=vec2(1.6,3.)*d.xz/max(.04,d.y)+vec2(clock*.035,0.);
        float haze=.66*noise(p)+.25*noise(2.6*p)+.09*noise(5.9*p);
        color=mix(color,vec3(1.1,.93,.86),smoothstep(.54,.78,haze)*.42*smoothstep(.03,.24,d.y));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome=shape(root,[0,0,0],new THREE.SphereGeometry(140,44,24),sky);
  dome.castShadow=false;
  scene.fog=new THREE.FogExp2(sea?0xd0b39b:0xf4ddae,sea?.021:.034);
  for(const light of scene.children) {
    if (light instanceof THREE.DirectionalLight) {
      light.position.set(-5,8,4);
      light.intensity=sea?1.8:2.75;
      light.color.set(sea?0xffc49a:0xffe5bc);
    }
    if (light instanceof THREE.HemisphereLight && sea) {
      light.color.set(0xb1d8ff);
      light.groundColor.set(0x958772);
      light.intensity=1.15;
    }
  }
  const hills = group(root,[0,0,0]);
  for(let layer=0; layer<3;layer++) {
    const vertices:number[]=[], indices:number[]=[];
    for(let i=0;i<=196;i++) {
      const angle=i*circle/196;
      const radius=31+layer*12+2.8*sin(angle*6+layer);
      const x=sin(angle)*radius,z=cos(angle)*radius;
      const height=(sea?2:5)+layer*1.48+(sea?1.6:2.7)*sin(7*angle+3*layer)+.96*sin(9*angle+layer)+.61*sin(27*angle)+random()*.55;
      const gap=sea?THREE.MathUtils.smoothstep(Math.abs(angle-2.6),.4,.95):1;
      vertices.push(x,-3,z,x,height*gap,z);
      if (i) indices.push(i*2-2,i*2,i*2+1,i*2+1,i*2-1,i*2-2);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    shape(hills,[0,0,0],geometry,new THREE.MeshBasicMaterial({color:[0x305752,0x466374,0x687790][layer],side:THREE.DoubleSide})).castShadow=false;
  }
  if(!sea) {
    box(root,[0,-.16,0],[96,.28,96],0x88a444);
    const branches:Parameters<typeof many>[2]=[], trunks:Parameters<typeof many>[2]=[];
    for(let index=0;index<170;index++) {
      const x=32*random()-16,z=-9-random()*18, height=1.5+random()*6;
      trunks.push({at:[x,height*.25,z],size:[.12,height*.55,.12],color:wood});
      for(let layer=0;layer<5;layer++) {
        const radius=(.23-.025*layer)*height;
        branches.push({at:[x,height*(.33+.134*layer),z],size:[radius,.43*height,radius],
          color:[0x264e39,0x346845,0x3c7949,0x4c8a4d,0x638c4e][layer]});
      }
    }
    many(hills,new THREE.CylinderGeometry(.68,1,1,6),trunks);
    many(hills,new THREE.ConeGeometry(1,1,8),branches);
    const blades:Parameters<typeof many>[2]=[], blooms:Parameters<typeof many>[2]=[];
    for(let i=0;i<4600;i++) {
      const x=random()*24-12,z=random()*16-11;
      if (Math.abs(x)<3.6 && z>-.96 && z<3.16) continue;
      const height=.13+random()*.34;
      blades.push({at:[x,height*.5-.04,z],size:[.046,height,.05],tilt:[random()-.5,0,random()-.5],color:[0x657a2e,0x698e39,0xb9bb53,0x8da52e][i%4]});
      if(i%6 || (Math.abs(x)<3.7 && z>2.7)) continue;
      blooms.push({at:[x,height,z],size:[.09,.065,.09],color:[0xffd836,0xffefe7,0x9f87d8,0xf89552][i/6%4]});
    }
    many(root,new THREE.ConeGeometry(1,1,4),blades);
    many(root,new THREE.IcosahedronGeometry(1),blooms);
    for(let i=-4;i<=4;i++) {
      const x=i*3;
      box(root,[x,.58,-3.8],[.19,1.25,.21],0xac8256,.03);
      for(const y of [.4,.95]) box(root,[x+1.5,y,-3.86],[3,.21,.1],0xe2bd8a);
    }
  }
  return { group,shape,box,post,oval,pipe,board,many,paint,random,sky };
}

function apiary(stage:Stage, initial:Moment): Exhibit {
  const {root}=stage;
  const {group,shape,post,box,oval,pipe,board,many,sky,random,paint}=landscape(stage,false);
  const silent=initial.number===13;
  const source=silent?"GaugeRow":"WeightRow";
  const names=[...new Set(initial.records.filter(r=>r.source===source).map(r=>String(r.values?.hive)))];
  let selected=0, hour="05", moment=initial, time=0, lastChange=0, firstWeight=false;
  const home=()=>stage.view([.8,3.82,10.3],[0,1.66,0],30);
  home();
  const hive=group(root,[-2,0,0]);
  const instruments=group(root,[1.83,0,.12]);
  const table=group(root,[0,0,.1]);
  for(const x of [-3,3]) for(const z of [-.96,1.09]){
    box(table,[x,.29,z],[.22,.65,.23],wood,.02);
    box(table,[x,.09,z],[.24,.09,.25],iron);
  }
  for(let i=0;i<7;i++){
    box(table,[-.09,.55,(i-3)*.421],[7.6,.18,.41],i%2?0xb7733e:0xbb7d48,.032);
    for (const x of [-3.42,3.42]) post(table,[x,.64,(i-3)*.421],.025,.025,.013,iron,8);
  }
  box(table,[0,.398,1.09],[6.54,.27,.14],0x603315,.033);
  const base=group(hive,[0,.72,0]);
  box(base,[0,0,0],[2.75,.16,2.34],iron,.05);
  const boxes=group(hive,[0,1.05,0]);
  const springs:THREE.Mesh[]=[];
  for(const x of [-1.04,1.04]) for(const z of [-.87,.87]){
    post(base,[x,.19,z],.066,.066,.33,iron);
    const spring=pipe(base,Array.from({length:41},(_,i)=>[x+.124*cos(i*.63),.05+i*.0085,z+.124*sin(i*.63)]),.026,brass);
    springs.push(spring);
  }
  box(boxes,[0,0,0],[2.79,.16,2.35],brass,.04);
  const siding=[0xf8c558,0x227672,0xf5cb70];
  for(let i=0;i<3;i++){
    const y=.4+i*.58;
    box(boxes,[0,y,0],[2.39,.571,1.94],siding[i],.035);
    for(const sign of [-1,1]){
      for(let j=0;j<3;j++) box(boxes,[1.19*sign,y-.2+j*.2,.91],[.035,.075,.14],0xba813e);
      box(boxes,[sign*1.21,y,0],[.07,.11,.63],wood,.015);
    }
    box(boxes,[0,y-.027,.975],[.69,.108,.05],0x704122,.018);
    box(boxes,[0,y+.025,1.01],[.77,.09,.096],brass,.01);
  }
  box(boxes,[0,.19,.999],[1.26,.132,.088],dark,.03);
  box(boxes,[0,.1,1.196],[1.64,.055,.45],0xc88d42,.015);
  const roof=group(boxes,[0,1.89,0]);
  box(roof,[0,0,0],[2.7,.145,2.24],iron,.035);
  for(const side of [-1,1]){
    const slope=group(roof,[side*.68,.2,0]);
    slope.rotation.z=-side*.26;
    box(slope,[0,0,0],[1.48,.14,2.33],teal,.035);
    for(let j=-3;j<=3;j++) box(slope,[0,.086,j*.37],[1.47,.052,.052],0x235e58,.018);
  }
  pipe(roof,[[0,.414,-1.18],[0,.414,0],[0,.414,1.18]],.06,brass);
  const gable=new THREE.Shape();
  gable.moveTo(-1.33,0); gable.lineTo(0,.35); gable.lineTo(1.33,0); gable.closePath();
  shape(roof,[0,.024,-1.07],new THREE.ExtrudeGeometry(gable,{depth:2.14,bevelEnabled:false}),0xe5b261);
  const tag=board(boxes,[0,1,1.095],1.58,.452);
  const live=board(hive,[0,.762,1.45],2.18,.45);
  const beeBodies=Array.from({length:12},(_,index)=>{
    const insect=group(hive,[0,0,0]);
    const shell=0xf9ac22;
    const abdomen=oval(insect,[-.05,0,0],[.104,.067,.064],shell);
    const black=0x39250f;
    for(const stripe of [-.095,-.042]) oval(insect,[stripe,0,0],[.03,stripe<-.08?.064:.069,stripe<-.08?.061:.066],black);
    oval(insect,[.044,.014,0],[.071,.071,.064],0xb47823);
    oval(insect,[.112,.018,0],[.049,.055,.053],black);
    const glass=new THREE.MeshPhysicalMaterial({color:0xedffff,transparent:true,opacity:.64,roughness:.16,side:THREE.DoubleSide});
    const wings=[-1,1].map(side=>{
      oval(insect,[.138,.028,.031*side],[.017,.025,.015],dark,10);
      pipe(insect,[[.13,.054,.02*side],[.16,.09,.045*side],[.185,.087,.056*side]],.004,black);
      for(let i=0;i<3;i++) pipe(insect,[[.066-i*.04,-.018,.025*side],[.063-i*.06,-.065,.07*side],[.073-i*.07,-.094,.05*side]],.006,black);
      const joint=group(insect,[.038,.053,.032*side]);
      const wing=oval(joint,[-.049,.011,.09*side],[.057,.012,.124],glass);
      wing.rotation.y=-side*.5;
      wing.castShadow=false;
      return joint;
    });
    insect.scale.setScalar(index===0?1.04:.57+random()*.32);
    return {insect,wings,abdomen,phase:random()*circle};
  });
  const flowerStalks:Parameters<typeof many>[2]=[],petals:Parameters<typeof many>[2]=[];
  for(let i=0;i<48;i++){
    const x=(i%2?1:-1)*(3.6+random()*1.32),z=.6+random()*2.17,height=.73+.52*random();
    flowerStalks.push({at:[x,height/2,z],size:[.022,height,.022],color:0x47692c});
    petals.push({at:[x,height+.01,z],size:[.085,.07,.085],color:0xcd8e20});
    for (let j=0;j<7;j++) {
      const angle=circle*j/7;
      petals.push({at:[x+.093*sin(angle),height-.024,z+.093*cos(angle)],size:[.066,.03,.104],tilt:[.24,angle,0],color:i%3?0xfff4dc:0xb6a5fc});
    }
  }
  many(root,new THREE.CylinderGeometry(.72,1,1,5),flowerStalks);
  many(root,new THREE.SphereGeometry(1,7,5),petals);
  const housing=box(instruments,[0,1.88,-.28],[3.29,2.49,1.42],silent?0x23665e:0x7e4229,.114);
  box(instruments,[0,1.88,.434],[3.13,2.36,.074],iron,.07);
  for(const x of [-1.47,1.47]) for(const y of [.813,2.96]) post(instruments,[x,y,.49],.057,.057,.083,brass,12).rotation.x=PI/2;
  for (const side of [-1,1]) {
    box(instruments,[1.18*side,.71,-.09],[.34,.28,1.5],0x67321e,.044);
    post(instruments,[1.09*side,3.18,-.29],.08,.08,.24,brass);
  }
  pipe(instruments,[[-1.09,3.24,-.29],[-.9,3.52,-.29],[0,3.56,-.29],[.9,3.52,-.29],[1.09,3.24,-.29]],.06,iron);
  const result=board(instruments,[0,1.245,.542],2.81,.816);
  const route:Point[]=[[-.6,.86,.52],[-.21,.71,.83],[.043,.69,1.11],[.45,.83,1.09],[.58,1.32,.86]];
  pipe(root,route,.052,dark);
  const cord = new THREE.CatmullRomCurve3(route.map(position));
  const current=oval(root,[0,0,0],[.092,.092,.092],new THREE.MeshBasicMaterial({color:0xffdb56}));
  const needle=group(instruments,[0,1.98,.56]);
  const records:ReturnType<typeof board>[]=[];
  const bulbs:THREE.MeshStandardMaterial[]=[];
  const sensor=group(instruments,[0,3.14,0]);
  const antenna=group(sensor,[1.38,0,-.29]);
  const gauge=group(instruments,[0,2.25,.51]);
  if (silent){
    post(antenna,[0,.48,0],.02,.044,.97,brass,16);
    oval(antenna,[0,.984,0],[.07,.07,.07],brass);
    for(let i=0;i<5;i++){
      const x=(i-2)*.51;
      const casing=post(instruments,[x,2.65,.561],.17,.17,.147,brass);
      casing.rotation.x=PI/2;
      const bulb=paint(0x143a36).clone();
      bulbs.push(bulb);
      oval(instruments,[x,2.65,.658],[.125,.125,.09],bulb);
      const marker=board(instruments,[x,2.11,.567],.44,.365);
      records.push(marker);
    }
  } else {
    const paper=board(gauge,[0,.093,0],2.79,1.048);
    paper.show("","",true);
    const ticks:Parameters<typeof many>[2]=[];
    for(let i=0;i<=40;i++){
      const angle=(i/40-.5)*1.763;
      const at:Point=[sin(angle)*1.375,-.996+cos(angle)*1.375,.057];
      ticks.push({at,size:[.015,i%5===0?.186:.08,.016],tilt:[0,0,-angle],color:i<20?red:iron});
    }
    many(gauge,new THREE.BoxGeometry(1,1,1),ticks);
    post(gauge,[0,-.303,.11],.12,.12,.12,brass).rotation.x=PI/2;
    box(needle,[0,.38,.109],[.041,.797,.033],red,.01);
    for(const sign of [-1,1]){
      const marker=board(gauge,[sign*1.169,.25,.075],.26,.236);
      marker.show(sign>0?"+":"−","",true);
    }
  }
  const reading=(record:Moment["records"][number])=>Number(record.values?.grams);
  let target=0,angle=0,velocity=0,weight=0,change=0,valid=false,signal=false, id="", activeRecord="";
  const graph=silent?"watch":"gains";
  function update(next:Moment) {
    const selectedHive=next.graphs.find(g=>g.id===next.graph)?.entities.find(e=>e.id===next.selected);
    if (selectedHive && selectedHive.id !== moment.selected) {
      const name=read(selectedHive,"hive")||read(selectedHive,"tag");
      const index=names.indexOf(name);
      if(index>=0) selected=index;
      if(read(selectedHive,"hour")) hour=read(selectedHive,"hour");
    }
    if(next.index!==moment.index) lastChange=time;
    moment=next;
    const name=names[selected];
    const inputs=moment.records.filter(r=>r.source===source && r.values?.hive===name && (silent || r.values?.hour===hour))
      .sort((a,b)=>String(a.values?.at).localeCompare(String(b.values?.at)));
    const latest=inputs.at(firstWeight&&!silent?0:-1);
    const measured=latest ? reading(latest) : 0;
    activeRecord=latest?.key??"";
    const elapsed=latest ? (Date.parse(moment.time)-Date.parse(String(latest.values?.at)))/60000-1 : Infinity;
    const output=moment.graphs.find(g=>g.id===graph)?.entities??[];
    const item=output.find(e=>e.type===(silent?"Hive":"Gain") && read(e,"tag")===(silent||initial.example?name:name+"/"+hour));
    id=item?.id??"";
    const gain=read(item,"gain"),condition=read(item,"condition");
    change=Number(gain)||0;
    valid=gain!=="";
    signal=!!latest&&elapsed===0;
    weight=measured;
    target=clamp(measured/500,0,1);
    tag.show(name);
    if(!silent) {
      result.show(valid?(change>0?"+":"")+change+" g":"No result",hour+":00 to "+String(Number(hour)+1).padStart(2,"0")+":00");
      live.show(latest?(firstWeight?"First  ":"Last  ")+measured+" g":"No reading","",true);
    } else {
      result.show(condition||"No result",valid?"Gain  "+change+" g":"Scale report");
      live.show(signal?measured+" g":"No reading","",true);
      const proof=output.filter(e=>e.type==="Proof" && read(e,"hive")===name);
      const shown=inputs.filter(r=>proof.some(p=>read(p,"tag")===r.values?.tag)).reverse();
      bulbs.forEach((lamp,i)=>{
        const minute=new Date(Date.parse(moment.time)-(5-i)*60000).toISOString();
        const r=inputs.find(r=>Date.parse(String(r.values?.at))===Date.parse(minute));
        const kept=!!r && shown.includes(r);
        lamp.color.set(kept?0xf6b62a:0x193334);
        lamp.emissive.set(kept?0xe78e12:0x000000);
        lamp.emissiveIntensity=1.05;
        records[i].show(r ? String(reading(r)) : "–",minute.slice(11,16),true);
        stage.pick(records[i].face,()=> {if(r)stage.record(source,r.key);});
      });
    }
  }
  const nextHive=()=>{selected=(selected+1)%names.length; update(moment); if(activeRecord)stage.record(source,activeRecord);};
  const weigh=()=>{firstWeight=!firstWeight;update(moment);if(activeRecord)stage.record(source,activeRecord);};
  const nextHour=()=>{hour=hour==="05"?"04":"05";update(moment);};
  stage.pick(result.face,()=>{if(id)stage.choose(id,graph);});
  stage.pick(housing,()=>{if(id)stage.choose(id,graph);});
  stage.pick(boxes,nextHive);
  stage.pick(live.face,weigh);
  stage.pick(needle,weigh);
  stage.pick(beeBodies[0].insect,()=>stage.view([-1.55,1.88,3.8],[-2,1.44,1.07],27));
  update(initial);
  return {
    update, actions:{
      ...names.length>1?{"Next hive":nextHive}:{},
      ...silent?{}:{"Compare weights":weigh},
      ...!silent&&!initial.example?{"Change hour":nextHour}:{},
      "Watch the bees":()=>stage.view([-1.5,1.86,4.03],[-2,1.46,1.07],31),
      "See the scale":home,
    },
    frame(seconds,delta) {
      time=seconds;
      sky.uniforms.clock.value=seconds;
      const aimed=-.87*clamp(change/75,-1,1);
      velocity+=((aimed-angle)*62-velocity*9)*delta;
      angle+=velocity*delta;
      needle.visible=valid&&!silent;
      needle.rotation.z=angle;
      boxes.position.y=damp(boxes.position.y,1.14-target*.17,12,delta);
      for(const spring of springs) spring.scale.y=(boxes.position.y-.81)/.34;
      current.visible=silent?signal:!!weight;
      current.position.copy(cord.getPoint((time*.78)%1));
      if(silent) antenna.rotation.z=.05*sin(2.8*time)*Math.exp(-Math.max(0,time-lastChange)*1.6);
      for(const [i,bee] of beeBodies.entries()){
        const {insect,wings,phase}=bee;
        const flight=(time*(i===0?.141:.072+i*.002)+phase)%1;
        const distance=Math.pow(Math.max(0,sin(flight*PI)),1.45);
        const side=i%2===0?-1:1;
        const x=sin(phase)*.4+side*distance*(i===0?.86:2.3+.68*cos(phase));
        const height=1.23+distance*(1.23+.86*sin(phase)+.36*cos(flight*circle*3+phase));
        insect.position.set(x,height+distance*.082*sin(6.2*time+phase),1.02+distance*(.93+.48*sin(time*1.8+phase)));
        insect.rotation.y=side*(flight>.5?0:PI)-.51*sin(time*3.1+phase);
        insect.rotation.z=.16*cos(time*4.8+phase);
        const flap=.62+sin(time*(37+i*.22)+phase)*.78;
        wings[0].rotation.x=flap;
        wings[1].rotation.x=-flap;
      }
    },
  };
}

function lighthouse(stage:Stage, initial:Moment):Exhibit {
  const {root}=stage;
  const {shape,box,post,group,oval,board,random,sky,many}=landscape(stage,true);
  const home=()=>stage.view([1.52,3.97,13.64],[.12,3.06,0],34.4);
  home();
  const waves=new THREE.ShaderMaterial({
    uniforms:{clock:{value:0},wind:{value:0}},
    vertexShader:`
      uniform float clock,wind;
      varying vec3 place;
      varying vec3 normalAt;
      varying float crest;
      void main(){
        vec3 p=position;
        float roll=1.25*p.x+1.6*p.y-clock*1.73;
        float surge=3.01*p.y-.7*p.x-clock*2.68;
        float breakWave=4.37*p.x+4.0*p.y+clock*3.2;
        float scale=.41+.74*wind;
        p.z=(.193*sin(roll)+.076*sin(surge)+.028*sin(breakWave))*scale;
        p.x+=.11*cos(roll)*scale;
        p.y+=.11*cos(roll)*scale;
        vec2 slope=scale*(.193*cos(roll)*vec2(1.25,1.6)+.076*cos(surge)*vec2(-.7,3.01)+.028*cos(breakWave)*vec2(4.37,4.));
        normalAt=normalize(vec3(-slope.x,1.,slope.y));
        crest=p.z;
        place=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:`
      uniform float clock,wind;
      varying vec3 place;
      varying vec3 normalAt;
      varying float crest;
      void main(){
        vec3 eye=normalize(cameraPosition-place);
        float farFade=1.-smoothstep(5.,33.,distance(cameraPosition,place));
        vec3 n=normalize(normalAt+.023*vec3(sin(22.*place.z+place.x+clock*4.),0.,cos(13.*place.x+clock)));
        float fresnel=pow(1.-max(0.,dot(n,eye)),3.);
        vec3 sky=vec3(.69,.52,.49);
        vec3 color=mix(vec3(.014,.16,.2),vec3(.006,.078,.142),wind);
        color=mix(color,sky,fresnel*.93);
        float light=dot(normalize(vec3(-.63,.14,-1.)),reflect(-eye,n));
        color+=vec3(2.,1.,.34)*pow(max(0.,light),60.);
        float distanceToRock=length((place.xz-vec2(-1.48,.15))*vec2(.8,1.1));
        float surf=sin(13.*distanceToRock+clock*2.)*.08;
        float foam=1.-smoothstep(1.93,2.53,distanceToRock+surf+crest);
        color+=.82*vec3(.69,.9,.93)*max(foam*smoothstep(.0,.14,crest+.06),smoothstep(.24,.3,crest))*farFade;
        gl_FragColor=vec4(mix(vec3(.17,.257,.293),color,farFade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sea=shape(root,[0,-.035,0],new THREE.PlaneGeometry(96,76,324,260),waves);
  sea.rotation.x=-PI/2;
  sea.receiveShadow=sea.castShadow=false;
  const island=group(root,[-1.46,0,-.25]);
  const rocks:Parameters<typeof many>[2]=[];
  for(let i=0;i<115;i++){
    const radius=2.79*random(),angle=random()*circle;
    const size=.3+.59*random();
    rocks.push({at:[radius*cos(angle),.48-.33*radius+random()*.3,.79*radius*sin(angle)],size:[size,.69*size,.8*size],
      tilt:[random(),random(),random()],color:[0x584944,0x41494c,0x383939,0x63635d][i%4]});
  }
  many(island,new THREE.DodecahedronGeometry(1),rocks);
  post(island,[0,.59,0],1.72,2,.64,0x4c5e43,17);
  const tower=group(island,[0,.9,0]);
  for(let i=0;i<5;i++) {
    post(tower,[0,.4+i*.77,0],.98-(i+1)*.083,.98-i*.083,.774,i%2?red:cream,48);
    post(tower,[0,.026+i*.77,0],.99-i*.083,.99-i*.083,.028,0xad825e,48);
  }
  box(tower,[0,.416,.93],[.46,.84,.095],iron,.036);
  for(let i=0;i<4;i++) box(tower,[(i-1.5)*.095,.41,.986],[.08,.75,.03],0x326563);
  oval(tower,[.118,.44,1.044],[.041,.041,.041],brass);
  for(let i=0;i<4;i++) {
    const windowFrame=group(tower,[0,1.218+i*.748,0]);
    windowFrame.rotation.y=i%2?-.41:.85;
    const depth=.879-i*.083;
    box(windowFrame,[0,0,depth],[.253,.414,.065],iron,.023);
    box(windowFrame,[0,0,depth+.04],[.154,.315,.021],new THREE.MeshBasicMaterial({color:0xffc563}));
    box(windowFrame,[0,0,depth+.06],[.044,.32,.018],iron);
    box(windowFrame,[0,0,depth+.06],[.2,.032,.018],iron);
  }
  for(let i=0;i<4;i++) post(tower,[0,3.78+i*.067,0],.72+.07*i,.6+.08*i,.072,i<3?cream:iron);
  const rail=shape(tower,[0,4.365,0],new THREE.TorusGeometry(.837,.024,8,64),brass);
  rail.rotation.x=PI/2;
  for(let i=0;i<20;i++) post(tower,[.837*sin(i*circle/20),4.18,.837*cos(i*circle/20)],.016,.016,.39,iron,6);
  post(tower,[0,4.147,0],.565,.555,.318,teal);
  for(let i=0;i<8;i++) post(tower,[.498*sin(i*PI/4),4.68,.498*cos(i*PI/4)],.032,.032,.864,iron,8);
  post(tower,[0,5.097,0],.703,.703,.095,iron);
  post(tower,[0,5.332,0],.156,.71,.388,teal);
  post(tower,[0,5.69,0],.04,.07,.445,brass);
  oval(tower,[0,5.91,0],[.086,.086,.086],brass);
  const beacon=new THREE.MeshBasicMaterial({color:0xb6b0a2});
  const lantern=oval(tower,[0,4.68,0],[.427,.404,.427],beacon,32);
  const glass=new THREE.MeshPhysicalMaterial({color:0xaadbed,transparent:true,opacity:.22,roughness:.2});
  shape(tower,[0,4.68,0],new THREE.CylinderGeometry(.497,.497,.785,40),glass).castShadow=false;
  const sweep=group(tower,[0,4.68,0]);
  const shaft=new THREE.ShaderMaterial({
    uniforms:{shade:{value:new THREE.Color()}}, transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false,
    vertexShader:`varying vec2 source;void main(){source=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 shade;varying vec2 source;
      void main(){gl_FragColor=vec4(shade,.29*source.y*source.y);}`,
  });
  const beam=shape(sweep,[0,0,4.52],new THREE.CylinderGeometry(.22,1.83,9,32,1,true),shaft);
  beam.rotation.x=-PI/2;
  beam.castShadow=false;
  const lamp=new THREE.PointLight(0xffce85,4,4);
  lamp.position.set(0,4.7,0);
  tower.add(lamp);
  const hut=group(island,[-1.17,.86,.57]);
  hut.rotation.y=-.22;
  box(hut,[0,.42,0],[1.38,.86,.96],cream,.045);
  for(const sign of [-1,1]) box(hut,[0,1,.3*sign],[1.58,.12,.79],red,.03).rotation.x=.48*sign;
  box(hut,[0,.365,.51],[.28,.72,.06],iron,.01);
  for(const sign of [-1,1]) box(hut,[sign*.433,.56,.51],[.28,.27,.045],0x83aeaf,.01);
  const sign=board(island,[.57,1.582,1.483],2.58,.997);
  for(const side of [-1,1]) post(island,[.57+side*.917,.966,1.399],.05,.05,.985,wood,12);
  const dock=group(root,[2.63,0,1.33]);
  for(let i=0;i<9;i++) box(dock,[0,.62,i*.272-.921],[3.46,.134,.267],i%2?0x935d3b:0x89512d,.025);
  for(const x of [-1.37,1.37]) for(const z of [-.82,1.09]){
    post(dock,[x,.196,z],.15,.16,1.65,wood,14);
    post(dock,[x,.92,z],.162,.162,.095,iron,14);
  }
  post(dock,[0,2.36,-.07],.056,.091,3.57,iron);
  const dial=group(dock,[0,1.89,0]);
  post(dial,[0,0,0],1.09,1.089,.22,brass,52).rotation.x=PI/2;
  post(dial,[0,0,.12],1.03,1.03,.05,iron,52).rotation.x=PI/2;
  for(let i=0;i<=24;i++) {
    const angle=(i/24-.5)*PI*1.283;
    box(dial,[sin(angle)*.877,cos(angle)*.877,.18],[.031,i%4?.12:.214,.04],i>15?0xf5a15b:cream).rotation.z=-angle;
  }
  const pointer=group(dial,[0,0,.24]);
  box(pointer,[0,.34,0],[.076,.913,.034],0xff6346,.02);
  post(dial,[0,0,.26],.11,.11,.07,brass).rotation.x=PI/2;
  const reading=board(dial,[0,-.562,.33],1.756,.693);
  const wheel=group(dock,[0,3.65,-.07]);
  for(let i=0;i<3;i++){
    const arm=group(wheel,[0,0,0]);
    arm.rotation.y=i*circle/3;
    box(arm,[.38,0,0],[.745,.051,.051],brass);
    const cup=shape(arm,[.785,0,0],new THREE.SphereGeometry(.232,21,14,0,PI),i?cream:red);
    cup.material.side=THREE.DoubleSide;
  }
  const rod=group(dock,[0,4.118,-.07]);
  post(rod,[0,.36,0],.03,.03,.83,brass);
  oval(rod,[0,.774,0],[.081,.081,.081],brass);
  const cloth=new THREE.PlaneGeometry(1.95,.794,36,10);
  shape(rod,[0,.391,0],cloth,new THREE.MeshStandardMaterial({color:red,side:THREE.DoubleSide,roughness:.9}));
  const seam=cloth.getAttribute("position");
  const tape=cloth.getAttribute("uv");
  const sail=group(root,[-4.4,0,-7]);
  post(sail,[0,.135,0],.85,.52,.47,wood,14).scale.z=.42;
  post(sail,[0,1.15,0],.037,.037,2,iron);
  const sailcloth=new THREE.Shape();
  sailcloth.moveTo(-.059,.44);sailcloth.lineTo(-.78,.44);sailcloth.lineTo(-.059,2.14);
  shape(sail,[0,0,0],new THREE.ShapeGeometry(sailcloth),new THREE.MeshStandardMaterial({color:cream,side:THREE.DoubleSide}));
  let speed=0, signal="", spin=0, wind=0, id="", record="";
  function update(moment: Moment) {
    const measurement=moment.changes.find(r=>r.source==="WindRow");
    speed=Number(measurement?.values?.speed??0);
    record=measurement?.key??"";
    const output=moment.graphs.find(g=>g.id==="lights")?.entities.find(e=>e.type==="Beacon");
    id=output?.id??"";
    signal=read(output,"flag");
    const color=signal==="Hold"?0xff411b:signal==="Clear"?0x7fffbb:0x9c9283;
    beacon.color.set(color);
    lamp.color.set(color);
    lamp.intensity=signal?4:0;
    shaft.uniforms.shade.value.set(color);
    sweep.visible=!!signal;
    sign.show(signal||"No signal",moment.time.slice(11,16),!signal);
    reading.show(record?String(speed):"No reading","Wind speed",true);
  }
  stage.pick(tower,()=>{if(id)stage.choose(id,"lights");});
  stage.pick(sign.face,()=>{if(id)stage.choose(id,"lights");});
  const examine=()=>{if(record)stage.record("WindRow",record);};
  stage.pick(dial,examine);
  stage.pick(wheel,examine);
  stage.pick(rod,examine);
  update(initial);
  return {
    update, actions:{
      "Read the wind":examine,
      "See the lamp":()=>stage.view([2,5.87,5],[-1.46,5.25,-.25],36),
      "See the coast":home,
    },
    frame(seconds,delta){
      sky.uniforms.clock.value=seconds;
      wind=damp(wind,speed/72,2.3,delta);
      spin+=delta*wind*9.5;
      wheel.rotation.y=spin;
      pointer.rotation.z=damp(pointer.rotation.z,(.5-speed/94)*PI*1.283,6,delta);
      waves.uniforms.clock.value=seconds;
      waves.uniforms.wind.value=wind;
      sweep.rotation.y=seconds*.78;
      const flicker=.96+.04*sin(seconds*2.44);
      lantern.scale.setScalar(signal?.406*flicker:.234);
      rod.rotation.y=-.24+.23*sin(seconds*1.67);
      for(let i=0;i<seam.count;i++){
        const u=tape.getX(i), v=tape.getY(i)-.5;
        const flutter=sin(u*10.5-seconds*(4+wind*10)+v*.92);
        seam.setXYZ(i,.028+(1.42+.3*wind)*u+.066*u*flutter, .74*v-.71*u*(1-wind)+.12*u*sin(5*u-seconds*5),u*flutter*(.16+.17*wind));
      }
      seam.needsUpdate=true;
      cloth.computeVertexNormals();
      sail.rotation.z=.106*sin(seconds*1.77);
      sail.position.y=.17*sin(seconds*1.62);
      sail.position.x=-6.82+1.1*cos(seconds*.083);
    },
  };
}

export function coast(stage:Stage, initial:Moment): Exhibit {
  return initial.number===12 ? lighthouse(stage,initial) : apiary(stage,initial);
}
