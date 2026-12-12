// Independent bark appearance presets; no geometry or phenology ownership.
// Texture files are local, prepared offline from CC0 sources.
const rows=[
 ["smooth-grey",[.65,.64,.60],.75,.35,[.85,.90,.86]],
 ["smooth-tropical",[.72,.69,.56],.72,.35,[.83,.92,.75]],
 ["smooth-lenticellate",[.58,.39,.30],.66,.5,[.91,.75,.63]],
 ["fine-vertical-fissures",[.55,.49,.42],.85,.85,[.83,.86,.82]],
 ["deep-vertical-fissures",[.46,.36,.27],.94,1.2,[.82,.85,.78]],
 ["interlocking-ridges",[.48,.41,.34],.9,1,[.87,.88,.81]],
 ["fine-scaly",[.53,.39,.30],.88,.8,[.89,.82,.74]],
 ["large-scaly-plates",[.59,.37,.25],.92,1.15,[.88,.78,.65]],
 ["reddish-fibrous",[.57,.32,.22],.91,1,[.95,.80,.68]],
 ["grey-fibrous",[.54,.51,.46],.92,.95,[.84,.88,.82]],
 ["white-papery",[.85,.82,.73],.73,.45,[.82,.75,.62]],
 ["reddish-papery",[.72,.47,.33],.76,.6,[.92,.82,.70]],
 ["mottled-exfoliating",[.72,.70,.57],.75,.55,[.88,.94,.83]],
 ["thick-corky",[.52,.36,.25],.97,1.35,[.87,.89,.79]],
 ["dark-irregular-cracked",[.37,.32,.27],.94,1.2,[.87,.91,.82]],
 ["ringed-palm",[.66,.59,.48],.82,.65,[.88,.95,.79]],
 ["rough-fibrous-palm",[.56,.42,.28],.96,1.2,[.90,.85,.70]],
 ["green-succulent-epidermis",[.35,.58,.31],.63,.25,[.82,1,.77]]
];
export const barkMaterials=Object.freeze(Object.fromEntries(rows.map(([id,fallback,roughness,normalIntensity,youngTint])=>[id,Object.freeze({
 id,fallback:Object.freeze(fallback),youngTint:Object.freeze(youngTint),baseTint:Object.freeze([1,1,1]),
 variation:.15,horizontalScale:1,verticalScale:1,roughness,normalIntensity,maturity:1,deterministicOffset:true
})])));
export function suggestedBarkMaterial(family){
 return ({excurrent:"fine-scaly",tiered:"large-scaly-plates",columnar:"grey-fibrous",decurrent:"deep-vertical-fissures",umbrella:"dark-irregular-cracked",tortuous:"thick-corky","multi-stem":"smooth-lenticellate",pendulous:"fine-vertical-fissures",palm:"ringed-palm",candelabra:"green-succulent-epidermis","segmented-succulent":"green-succulent-epidermis","tropical-emergent":"smooth-tropical"})[family]||"smooth-grey";
}
const ranges={variation:[0,.4],horizontalScale:[.25,8],verticalScale:[.25,8],roughness:[0,1],normalIntensity:[0,2],maturity:[0,1]};
function hash(seed,salt){let h=(seed^salt)>>>0;h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return ((h^(h>>>16))>>>0)/4294967296;}
export function sampleBarkMaterial(id,seed,overrides={}){
 const p=barkMaterials[id];if(!Object.hasOwn(barkMaterials,id))throw new RangeError("Unknown bark material");
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError("seed");
 for(const k of Object.keys(overrides))if(!Object.hasOwn(ranges,k)&&k!=="baseTint"&&k!=="deterministicOffset")throw new RangeError(k);
 const o={...p,...overrides};
 for(const [k,[a,b]] of Object.entries(ranges))if(!Number.isFinite(o[k])||o[k]<a||o[k]>b)throw new RangeError(k);
 if(!Array.isArray(o.baseTint)||o.baseTint.length!==3||o.baseTint.some(x=>!Number.isFinite(x)||x<0||x>1))throw new RangeError("baseTint");
 if(typeof o.deterministicOffset!=="boolean")throw new RangeError("deterministicOffset");
 const gain=1+(hash(seed,0x7ca9ef15)*2-1)*o.variation;
 const tint=o.baseTint.map((x,i)=>x*gain*(p.youngTint[i]+(1-p.youngTint[i])*o.maturity));
 return {...o,tint,normalIntensity:o.normalIntensity*(.25+.75*o.maturity),offset:o.deterministicOffset?[hash(seed,0x7352d41e),hash(seed,0xae39a563)]:[0,0]};
}
export function barkTextureBytes(width,height,bytesPerPixel=4){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw new RangeError("texture size");
 let n=0;for(;;){n+=width*height*bytesPerPixel;if(width===1&&height===1)return n;width=Math.max(1,width>>1);height=Math.max(1,height>>1);}
}
export const barkTextureDimensions=Object.freeze({albedo:Object.freeze([512,512]),normal:Object.freeze([256,512])});
