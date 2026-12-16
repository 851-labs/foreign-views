// Orthographic projection. The sphere, highlighted orbit, and point pass
// share the same coordinate system. The Earth rotates below the orbit planes.
constant float tau = 6.28318530718;
constant float3 ice = float3(.23,.83,1.);
constant float3 amber = float3(1.,.66,.20);

float3 yaw(float3 p, float a) {
    float c = cos(a), s = sin(a);
    return float3(c*p.x+s*p.z, p.y, c*p.z-s*p.x);
}
float3 pitch(float3 p, float a) {
    float c = cos(a), s = sin(a);
    return float3(p.x,c*p.y-s*p.z,c*p.z+s*p.y);
}
float3 toEye(float3 p, constant GWFrame &f) {
    return pitch(yaw(p,-f.params[5]),f.params[6]);
}
float pixels(constant GWFrame &f) {
    return min(f.size.x, f.size.y)*.355*f.params[8];
}
float random2(float2 p) {
    float3 u = fract(p.xyx * float3(.1031,.1030,.0973));
    u += dot(u,u.yzx+33.33);
    return fract((u.x+u.y)*u.z);
}
float gridLine(float x, float thickness) {
    float width = max(.0001, fwidth(x));
    return 1.-smoothstep(.0, thickness*width, abs(fract(x+.5)-.5));
}
float3 world(float3 n, constant GWFrame &f, texture2d<float> land) {
    float3 ground = yaw(pitch(n, -f.params[6]), f.params[5]);
    float2 uv = float2(atan2(ground.x,ground.z)/tau+.5, .5-asin(clamp(ground.y,-1.,1.))*2./tau);
    constexpr sampler s(coord::normalized, filter::linear, s_address::repeat, t_address::clamp_to_edge);
    float mask = land.sample(s,uv).r;
    float coast = 1.-abs(2.*mask - 1.);
    float solar = saturate(.48+.79*dot(n,normalize(float3(.75,.7,.28))));
    float ocean = .46+.58*solar;
    float3 color = mix(float3(.018,.06,.116),float3(.042,.214,.365), solar) * ocean;
    float2 cell = uv*float2(910.,455.);
    float d = length(fract(cell)-.5);
    float seed = random2(floor(cell));
    float dots = (1.-smoothstep(.10,.31,d))*smoothstep(.1,.95,n.z);
    float3 continent = mix(float3(.034,.132,.185),float3(.27,.72,.82),solar);
    continent += ice * (.062*(seed-.5) + .18*dots);
    continent += float3(1.,.62,.18)*dots*2.1*smoothstep(.68,1.,seed)*pow(1.-solar,2.);
    color = mix(color, continent, mask);
    color += (.07+.35*solar)*coast*ice;
    float grid = max(gridLine(uv.x*24.,1.4),gridLine(uv.y*12.,1.4));
    color += f.params[7]*ice*grid*.17*smoothstep(.03,.43,n.z);
    float rim = 1.-n.z;
    color += float3(.12,.54,1.) * (.87*pow(rim,3.)+.38*pow(rim,10.)) * (.48+.8*solar);
    return color;
}

struct Orbit { float3 u, v; };
Orbit basis(float4 seed, constant GWFrame &f) {
    float node = seed.z - tau*f.time/86164.;
    float3 u = toEye(yaw(float3(0.,0.,1.),node),f);
    float3 v = toEye(yaw(float3(cos(seed.y),sin(seed.y),0.),node),f);
    return { u*seed.x, v*seed.x };
}

float3 position(Orbit orbit, float4 seed, constant GWFrame &f) {
    float radius = seed.x*6371.;
    float phase = seed.w + f.time*sqrt(398600.44/(radius*radius*radius));
    return orbit.u*cos(phase)+orbit.v*sin(phase);
}

// Distance to a projected orbit. Use the signed area of the two basis
// vectors to avoid a matrix inversion, including nearly edge-on orbits.
float track(float2 p, Orbit orbit, float radius, float z, float px) {
    float3 a = orbit.u, b = orbit.v;
    float det = a.x*b.y - a.y*b.x;
    float2 q = float2(p.x*b.y-p.y*b.x, p.y*a.x-p.x*a.y);
    float k = length(q);
    float slope = max(.001,length((q.x*float2(b.y,-b.x) + q.y*float2(-a.y,a.x))/max(.001,k)));
    float dist = abs(k-abs(det))/slope * px;
    float depth = dot(q,float2(a.z,b.z))/max(.0001,k)*sign(det);
    float mask = (z > 0. && depth < z-.002) ? .08 : 1.;
    mask *= 1.-smoothstep(radius-.004,radius+.008,length(p));
    if (depth < 0.) mask *= .28*step(0.,cos(68.*atan2(q.y,q.x)));
    return mask*(1.-smoothstep(.46,1.93,dist)+.18*exp(-dist*.37));
}

fragment float4 gwFragment(GWVertex v [[stage_in]], constant GWFrame &f [[buffer(0)]],
                           texture2d<float> land [[texture(0)]]) {
    float px = pixels(f);
    float2 uv = (v.uv-.5)*float2(1,-1);
    float2 p = uv * f.size / px;
    float r = length(p);
    float z = sqrt(saturate(1.-dot(p,p)));
    // A subtle, deterministic star field behind the globe.
    float2 stars = v.position.xy/float2(19.,19.);
    float seed = random2(floor(stars));
    float2 offset = float2(seed, random2(floor(stars)+32.));
    float sparkle = smoothstep(.73,1.,seed)*exp(-106.*length_squared(fract(stars)-.18-offset*.64));
    float3 space = float3(.024,.039,.069)+float3(.022,.076,.118)*exp(-.43*r*r);
    space += float3(.65,.81,1.) * sparkle * (.39+.12*sin(12.*seed+f.time*.015));
    float3 color = space;
    if (r < 1.) color = world(float3(p,z),f,land);
    else {
        float strength = .38+.56*saturate(.58+.52*p.x+.42*p.y);
        color += float3(.065,.49,1.)*strength*(.83*exp(-33.*(r-1.))+.25*exp(-5.1*(r-1.)));
    }
    float4 selected = float4(f.params[0],f.params[1],f.params[2],f.params[3]);
    Orbit current = basis(selected,f);
    color += amber*track(p,current,selected.x,z,px);
    float3 s = position(current,selected,f);
    float dist = length(p-s.xy)*px;
    float aura = 1.0 - smoothstep(1.2,2.8,abs(dist-15.));
    float marker = 1.0 - smoothstep(5.,7.,dist);
    float strength = s.z < z && r < 1. ? .42 : 1.;
    color = mix(color, amber, strength * max(aura,marker));
    color += strength * amber * (.64*exp(-dist*.095)+.65*marker);
    color += .014*(random2(v.position.xy)-.5);
    return float4(color,1.);
}

struct Dot {
    float4 position [[position]];
    float size [[point_size]];
    float4 color;
};
vertex Dot gwPointVertex(uint i [[vertex_id]], constant GWFrame &f [[buffer(0)]],
                        device const float4 *catalog [[buffer(1)]]) {
    float4 seed = catalog[i];
    float3 p = position(basis(seed, f),seed,f);
    float2 clip = p.xy*pixels(f)*2./f.size;
    bool hidden = (p.z < 0. && dot(p.xy,p.xy) < 1.) || i == uint(f.params[4]);
    float fade = clamp(1.-f.params[9]/19000.,.46,1.);
    float alpha = (.55+.36*saturate(p.z))*fade;
    float3 color = mix(float3(.35,.73,.99),float3(.88,1.,1.),saturate(p.z));
    float size = (i % 13 == 0 ? 5.9 : 3.6) * (.67+.33*fade);
    return {float4(hidden ? float2(-4.) : clip,0.,1.), size, float4(color,alpha)};
}
fragment float4 gwPointFragment(Dot v [[stage_in]], float2 coord [[point_coord]]) {
    float a = 1.-smoothstep(.19,.5,length(coord-.5));
    return float4(v.color.rgb,v.color.a*a);
}
