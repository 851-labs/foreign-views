// A (p,q) torus knot with a twisted band of satellite strands.
fragment float4 fvFragment(FVVertex v [[stage_in]], constant FVFrame &f [[buffer(0)]]) {
    float2 px = (v.uv - 0.5) * f.size;
    float span = min(f.size.x, f.size.y);
    float2 uv = px / span;
    float3 bg = mix(float3(.027,.032,.06),float3(.074,.084,.142),exp(-4.0*dot(uv,uv)));
    if (f.params[4] > 0.5) {
        float stepSize = span / 12.0;
        float2 d = abs(fract(px / stepSize + .5) - .5) * stepSize;
        float line = 1.0 - smoothstep(.25,1.15,min(d.x,d.y));
        float dotMark = 1.0 - smoothstep(1.3,2.3,length(d));
        float axes = 1.0 - smoothstep(.5,1.5,min(abs(px.x),abs(px.y)));
        bg += (.036*line + .085*dotMark + .032*axes) * float3(f.params[7],f.params[8],f.params[9]);
    }
    return float4(bg,1.);
}

struct KnotPoint {
    float4 position [[position]];
    float size [[point_size]];
    float4 color;
    float core;
};

float2 spin(float2 v, float t) {
    float c = cos(t), s = sin(t);
    return float2(c*v.x-s*v.y, c*v.y+s*v.x);
}

vertex KnotPoint fvPointVertex(uint i [[vertex_id]], constant FVFrame &f [[buffer(0)]],
                               device const float4 *seeds [[buffer(1)]]) {
    float4 seed = seeds[i];
    float t = seed.x, w = seed.y, core = seed.z;
    float p = f.params[0], q = f.params[1];
    float phase = f.time * .36;
    float a = q * t + .06 * sin(phase);
    float b = p * t;
    float ribbon = f.params[2] * .197 * w;
    float angle = 3. * t + phase + w * .53;
    float r = .632 + .268 * cos(a) + ribbon * sin(angle);
    float3 pos = float3(r * cos(b), r * sin(b), .34 * sin(a) + ribbon * cos(angle));
    pos.xz = spin(pos.xz, f.params[5] + .38 * sin(.7 * phase));
    pos.yz = spin(pos.yz, f.params[6] + .2 * sin(phase));
    pos.xy = spin(pos.xy, phase*.32 + .5);
    float depth = saturate(.52 + .85 * pos.z);
    float span = min(f.size.x,f.size.y);
    float2 clip = pos.xy * span * .93 / f.size * (1.0 + .1 * pos.z);
    float fader = .5 + .5 * sin(a + .55 * cos(b) + .88 * w + .35 * phase);
    float3 first, last, mid;
    if (f.params[3] < .5) {
        first = float3(.11,.98,1.); mid = float3(.48,.37,1.); last = float3(1.,.32,.74);
    } else if (f.params[3] < 1.5) {
        first = float3(1.,.12,.35); mid = float3(.99,.44,.1); last = float3(1.,.93,.52);
    } else {
        first = float3(.13,.46,1.); mid = float3(.03,.92,.8); last = float3(.76,1.,.58);
    }
    float3 ink = mix(mix(first,mid,smoothstep(.0,.6,fader)),last,smoothstep(.5,1.,fader));
    float flash = pow(saturate(.5 + .5 * cos(5.*t - phase*5. - .55*w)), 32.);
    ink = mix(ink,float3(1.,.99,.96),.62*flash);
    float intensity = (.48 + .64*depth) * (.8 + .2*abs(w));
    float d = max(.7, span / 1000.);
    float edge = step(.95, abs(w));
    float size = core > 0. ? d * (3.1 + 1.3*edge + 1.5*flash) : d * 19.;
    float alpha = core > 0. ? .74 : .043;
    return {float4(clip,0.,1.), size, float4(ink * intensity, alpha), core};
}

fragment float4 fvPointFragment(KnotPoint v [[stage_in]], float2 coord [[point_coord]]) {
    float r = length(coord - .5);
    float shape = v.core > 0. ? 1.-smoothstep(.17,.5,r) : exp(-18.*r*r);
    return float4(v.color.rgb, shape*v.color.a);
}
