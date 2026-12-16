// A family of folded, translucent ribbons. Both the shader and the web
// editor interpolate the same five points with a Catmull–Rom spline.
float envelope(float x, constant GWFrame &f) {
    float q = saturate(x) * 4.0;
    int i = min(int(q), 3);
    float t = q - float(i);
    float a = f.params[7 + max(0, i - 1)], b = f.params[7 + i];
    float c = f.params[8 + i], d = f.params[7 + min(4, i + 2)];
    return saturate(b + 0.5 * t * ((c-a) + t * ((2*a-5*b+4*c-d) + t * (3*(b-c)+d-a))));
}

float3 hue(float t, device const float *p) {
    t = saturate(t) * 3.0;
    int i = min(2, int(t));
    int k = 12 + i * 3;
    return mix(float3(p[k],p[k+1],p[k+2]), float3(p[k+3],p[k+4],p[k+5]), t - float(i));
}

float hash21(float2 p) {
    float3 v = fract(p.xyx * float3(.1031,.1030,.0973));
    v += dot(v, v.yzx + 33.33);
    return fract((v.x + v.y) * v.z);
}

float2 rotate2(float2 p, float a) {
    float c = cos(a), s = sin(a);
    return float2(c*p.x - s*p.y, s*p.x + c*p.y);
}

fragment float4 gwFragment(GWVertex v [[stage_in]], constant GWFrame &f [[buffer(0)]],
                           device const float *p [[buffer(1)]]) {
    float2 uv = v.uv;
    int mode = int(p[0]);
    float bend = p[1], lines = p[2], light = p[3];
    float2 focus = float2(p[4], p[5]) - 0.5;
    float t = f.time * .39 + p[6];
    float2 ratio = f.size / min(f.size.x,f.size.y);
    float2 pos = (uv - .5 - focus*.75) * ratio;
    float2 q = rotate2(pos, .34 + .10*sin(t*.57));
    float r = length(pos) * (mode == 1 || mode == 2 ? 1.16 : 1.0);
    float angle = atan2(pos.y,pos.x);
    float env = envelope(uv.x, f);
    float3 col = float3(.019,.017,.047) + .055*hue(.05,p)*exp(-4.0*r*r);
    col += .055*hue(.55,p) * exp(-9.0*length_squared(pos - float2(.28,-.16)));
    float3 sum = 0;
    const float tau = 6.2831853;

    // Each sheet has a different phase and a caustic along the fold. Signed
    // distance and screen derivatives keep the individual filaments antialiased.
    for (int j=0; j<5; ++j) {
        float k = float(j) - 2.;
        float phase = k*.72;
        float a = t + phase;
        float x = q.x;
        float height, width, along;
        if (mode == 0) {
            along = x * 5.4 + t * .74;
            float wave = sin(along + phase*.58 + .62*sin(x*4.1-t*.67));
            float fold = sin(2.25*along - t*2.5 + phase*.91);
            float center = (.05+.23*bend)*wave + bend*.049*fold + .021*k;
            center += (env-.5)*.21*cos(phase+along*.43);
            height = q.y - center;
            width = (.055 + .156*env) * (.75 + .46*cos(along-1.7*phase - t*.84));
        } else if (mode == 1) {
            along = angle * 2.0;
            float ring = .264 + .019*k + bend*.103*sin(3.*angle+t+phase+.8*cos(2.*angle-a));
            height = r - ring;
            width = .029 + .105*env + .026*cos(angle*4.+phase-t);
        } else if (mode == 2) {
            along = angle * 5.;
            float petals = sin(along + t + phase + 1.7*r + .4*sin(3.*angle-t));
            height = r - (.105 + .22*env + bend*.146*petals + k*.021);
            width = .04 + .078*env + .028*cos(2.*along-a);
        } else {
            along = q.x * 3.9 + .7*t;
            height = q.y + .04 + (.07+.17*bend)*sin(along+a*.6 + .55*cos(2.*along-t+phase)) + k*.022;
            width = .05 + env*.24 + .04*cos(2.*along+a);
        }

        float s = height / max(.024, width);
        float u = abs(s);
        float caustic = abs(u-.86);
        float spread = .014 + .05*(1.-lines);
        float crest = exp(-caustic*78.) + .28*exp(-caustic*10.);
        float fabric = exp(-u*u*1.8);
        float bands = (s + .053*sin(7.*s+along+a))*(10.+lines*49.);
        if (mode == 3) bands = (x + .14*sin(along+phase+t*.6) + .07*s)*(32.+lines*89.);
        float aa = max(.002, fwidth(bands));
        float dist = abs(fract(bands+.5)-.5);
        float filament = (1.-smoothstep(spread,spread + aa,dist)) * spread/(spread+.5*aa);
        filament *= 1.-smoothstep(.35, .9, aa);
        float lamina = .45 + .55*pow(.5+.5*sin(10.*s+along+phase+1.7*t), 2.);
        float glint = pow(.5+.5*cos(along - a*1.7 + 2.3*s), 4.);
        float c = .43 + .153*k + .22*sin(along-a*.4+s*.7) + .17*s;
        float3 pigment = hue(c*.9,p);
        float3 dye = pigment * mix(pigment, float3(1.), .14);
        float3 edge = mix(dye,hue(c+.15,p),.32);
        float alpha = (1.-smoothstep(.87,1.02,u));
        float shine = .38 + .85*env;
        float3 sheet = dye * ((.14*lamina + .16*glint) * alpha + .052*fabric);
        sheet += edge * (crest*(.32+.48*glint) + .54*filament*alpha + .1*glint*fabric);
        sheet += dye * light * (.13*exp(-u*u*.52) + .10*exp(-caustic*3.8));
        sheet += .37*pow(glint,3.)*exp(-caustic*45.);
        sum = sum * (1.0 - alpha*.18) + sheet * shine;
    }
    if (mode == 1 || mode == 2) sum *= smoothstep(0.,.09,r);
    col += sum * (.78 + 1.25*light);
    col = 1.0 - exp(-1.34*col);
    col *= 1. - .33*smoothstep(.22,.79, length(uv-.5));
    // Stationary film grain and sparse backlit particles.
    float noise = hash21(v.position.xy);
    float2 cell = uv * f.size * .075;
    float dust = hash21(floor(cell));
    float star = smoothstep(.974,1.,dust)*exp(-49.*length_squared(fract(cell)-.5));
    col += .023*(noise-.5) + star*(.34+.18*sin(50.*dust+t))*hue(dust,p);
    return float4(col,1.);
}
