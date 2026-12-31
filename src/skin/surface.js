// The worker lays out loose skin or rows of overlapping scales. A coat can use either
// layout. Keep these as uniforms so the valley still needs only three skin programs.
export const surfaces = {fur: 1, feathers: 2, shell: 3}

export const hideDetail = /* glsl */`
    if (skinMapSize.z == 1.) {
      // Short fur. Project noise back to the roots of two neighbouring tufts along
      // the grain. Their weights trade places as the guard hairs taper to a point.
      float coat = flesh * (1. - wet) * (1. - .9 * vPart.z) * smoothstep(.14, .56, leg)
        * (1. - .8 * smoothstep(.55, .96, face));
      slope *= 1. - .71 * coat; lost *= 1. - .75 * coat; cave *= 1. - .6 * coat;
      skRough = mix(skRough, .78 + .08 * grit.a, coat);
      float detail = coat * (1. - smoothstep(.13, .38, pixel / grain));
      if (detail > 0.) {
        float tuft = grain * 1.35, f = fract(along / tuft + skinBody.z);
        vec3 comb = G + B * (.24 * grit.r + .16 * soft.g);
        vec3 root = P / tuft - f * comb + skinBody.w;
        vec4 first = textureGrad(skinNoise, root, dx / tuft, dy / tuft);
        vec4 next = textureGrad(skinNoise, root + comb, dx / tuft, dy / tuft);
        vec4 hair = 2. * mix(first, next, smoothstep(.05, .95, f)) - 1.;
        float tips = smoothstep(.15, .72, hair.a + .35 * hair.g);
        tint *= 1. + detail * (.29 * hair.r + .38 * hair.a + .32 * tips);
        slope += detail * (B * (.33 * hair.g + .15 * hair.a) - G * (.09 + .12 * tips));
        skRough -= .22 * detail * tips;
      }
    } else if (skinMapSize.z == 3.) {
      // Hard plates wrap down the sides of the carapace. Bend their staggered
      // rows round the spine and leave flexible skin between the legs.
      // The crab has armoured legs and a broad carapace. Use smaller plates
      // on the long, narrow strand. End both before the eye sockets.
      float span = mix(.135, .18, step(.9, skinLegs.y)) * tall, px = pixel / span;
      float armour = flesh * (1. - wet) * (1. - vPart.z) * smoothstep(.23, .58, back)
        * (1. - smoothstep(.12, .45, limb)) * (1. - smoothstep(.015, .25, face));
      float detail = armour * (1. - smoothstep(.07, .25, px));
      skRough = mix(skRough, .38 + .08 * hand.g, armour);
      skSoft *= 1. - .8 * armour; slope *= 1. - .8 * armour; lost *= 1. - .85 * armour;
      if (detail > 0.) {
        float side = sign(P.x) * smoothstep(.04, .22, abs(P.x) / tall);
        vec2 q = vec2(.82 * P.x - .55 * side * (P.y - tall), P.z + .28 * abs(P.x)) / span;
        q += .12 * soft.rg + .052 * grit.ga;
        const vec2 period = vec2(1.73205, 1.);
        vec2 u = mod(q + period * .5, period) - period * .5, v = mod(q, period) - period * .5;
        vec2 cell = dot(u, u) < dot(v, v) ? u : v;
        vec2 outward = sign(cell) * (abs(cell.y) > 1.73205 * abs(cell.x) ? vec2(0., 1.) : vec2(.866025, .5));
        float rim = 2. * dot(outward, cell), seam = smoothstep(.81 - px, .99 + px, rim);
        float phase = 27. * rim + 1.8 * grit.r, growth = 1. - smoothstep(.015, .055, px);
        vec3 radial = vec3(.82 * outward.x + .28 * sign(P.x) * outward.y, -.55 * side * outward.x, outward.y);
        slope -= radial * detail * (.22 * rim + .7 * seam + growth * .10 * sin(phase));
        tint *= 1. + detail * (.11 * growth * cos(phase) + .18 * rim - .52 * seam);
        skRough += .3 * detail * seam; cave = mix(cave, .72 * seam, detail); crust = mix(crust, seam, detail);
      }
    } else {
      // Dry creases keep a dark edge, with polished islands of hide between.
      float relief = flesh * (1. - smoothstep(.075, .29, pixel / grain));
      float crown = smoothstep(.68, .85, high);
      tint *= 1. + relief * (.095 * crown - .31 * deepest);
      skRough -= .17 * relief * crown * smoothstep(-.6, .5, grit.g + soft.a);
      slope += .31 * relief * a.xyz;
    }
`

export const wetDetail = /* glsl */`
    // A film collects around pores. Individual raised glands break its smooth reflection.
    float moisture = smoothstep(-.52, .55, hand.g + .53 * grit.g + .39 * soft.a);
    float film = flesh * (.18 + .68 * moisture) * (1. - .62 * wart);
    skCoat = max(skCoat, film);
    skRough = mix(skRough, .29 + .13 * wart, film);
    float detail = flesh * (1. - smoothstep(.08, .34, pixel / grain));
    tint *= 1. + detail * (.24 * wart - .16 * smoothstep(.13, .29, .42 - high));
    slope += .24 * detail * a.xyz;
`

export const scaleDetail = /* glsl */`
      float px = pixel / max(s.size, 1e-5), cover = show * (1. - bare);
      if (skinMapSize.z == 2.) {
        // A contour feather has a swept shaft and two vanes. The barbs angle
        // towards the free tip on either side of the shaft and vary by feather.
        float x = s.where.x, y = s.where.y - .09 * x * (x + .45) * (luck.y - .5);
        float shaft = (1. - smoothstep(.012, .048 + px, abs(y))) * (1. - smoothstep(.12, .66, x));
        float vane = x - abs(y) * (.78 + .35 * luck.z + .31 * abs(y));
        float strand = (32. + 12. * luck.x) * vane + 2.6 * grit.a + .6 * sin(9. * x + luck.z * 23.);
        float barbs = sin(strand) * (1. - smoothstep(.034, .085, px));
        float quill = shaft * (1. - smoothstep(.04, .13, px));
        float fringe = smoothstep(.25, .78, x + .43 * abs(y)) * (1. - edge);
        // Compress the hard scale bevel to a soft overlapping edge. A few
        // barbs separate near the tip, interrupting the otherwise regular row.
        float split = smoothstep(.53, .92, barbs) * smoothstep(.32, .83, s.rim);
        cave *= 1. - .66 * cover;
        slope *= 1. - .62 * cover;
        tint = mix(tint, 1. + .22 * (luck.x - .5) + .12 * fringe + .48 * quill
          + .19 * barbs - .45 * split - .14 * groove, cover);
        slope += cover * (G * (.14 * barbs) - B * sign(y) * (.34 * quill + .17 * barbs + .12 * fringe));
        luck.w = mix(luck.w, .86 - .6 * quill, cover);
      } else {
        // Raised, polished scutes have broader growth rings than reptile scales.
        bool shell = skinMapSize.z == 3.;
        float rings = cover * (1. - smoothstep(.015, .052, px)) * smoothstep(.14, .38, s.rim);
        float phase = s.rim * (shell ? 22. : 32.) + 3.6 * luck.z + 1.6 * grit.r;
        tint *= 1. + rings * cos(phase) * (shell ? .15 : .09) + cover * (.14 * worn - .17 * groove);
        slope -= (G * s.where.x + B * s.where.y) * rings * sin(phase) * (shell ? .33 : .21);
        luck.w = mix(luck.w, (shell ? -.69 : -.31) + .95 * luck.w + .65 * edge, cover);
      }
`
