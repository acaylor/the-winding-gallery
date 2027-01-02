// Generate the half-turn panorama for public/sky.js. See ASSETS.md for build steps.
// This runs only when authoring the sky. The game samples the baked result.
// Angles are in radians. Color ramps use display RGB values in the range 0..255.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>
#include <random>
using std::clamp;
using std::max;
using std::min;

namespace {

constexpr float pi = 3.14159265f;
struct Vec3 {
    float x, y, z;
    Vec3 operator+(Vec3 b) const { return {x+b.x, y+b.y, z+b.z}; }
    Vec3 operator-(Vec3 b) const { return {x-b.x, y-b.y, z-b.z}; }
    Vec3 operator*(float n) const { return {x*n, y*n, z*n}; }
    float sq() const { return x*x+y*y+z*z; }
};
template<class T> T mix(T a, T b, float u) { return a + (b-a)*u; }
float sat(float a) { return clamp(a, 0.f, 1.f); }
float curve(float a) { return a*a*(3-2*a); }
float ramp(float a, float b, float x) { return curve(sat((x-a)/(b-a))); }
float gauss(float x) { return expf(-x*x); }
float frac(float x) { return x-floorf(x); }

std::mt19937 rng(99228);
float uniform() { return (rng()>>8)*(1.f/16777216); }

// One tile of smoothly rounded cloud cells, one of turbulence.
constexpr int N = 128, mask = N-1;
using Grid = float[N][N][N];
Grid puff, grain;
void prepare() {
    constexpr int cells = 8;
    constexpr int wrap = cells-1;
    Vec3 centers[cells][cells][cells];
    for (auto &row : centers) for (auto &col : row) for (auto &c : col)
        c = {uniform(), uniform(), uniform()};
    for (auto &row : grain) for (auto &col : row) for (auto &g : col)
        g = uniform()*2-1;
    #pragma omp parallel for
    for (int z = 0; z<N; z++) for (int y = 0; y<N; y++) for (int x = 0; x<N; x++) {
        const Vec3 p = Vec3{float(x), float(y), float(z)}*(float(cells)/N);
        float best = 5;
        for (int k = int(p.z)-1; k<=int(p.z)+1; k++)
        for (int j = int(p.y)-1; j<=int(p.y)+1; j++)
        for (int i = int(p.x)-1; i<=int(p.x)+1; i++) {
            Vec3 c = centers[k&wrap][j&wrap][i&wrap]+Vec3{float(i), float(j), float(k)};
            best = min(best, (p-c).sq());
        }
        puff[z][y][x] = .86f-2.64f*best;
    }
}

float sample3(const Grid &data, Vec3 p, int wrap = mask) {
    int i = int(floorf(p.x)), j = int(floorf(p.y)), k = int(floorf(p.z));
    float u = p.x-i, v = p.y-j, t = p.z-k;
    auto line = [&](int y, int z) {
        const float *row = data[z&mask][y&wrap];
        return mix(row[i&wrap], row[(i+1)&wrap], u);
    };
    return mix(mix(line(j, k), line(j+1, k), v), mix(line(j, k+1), line(j+1, k+1), v), t);
}

// A storm deck shaped by broad convection, clusters of billows and wind erosion.
// The overhead projection spans eight world units. Its octaves must wrap
// exactly in X and Y, including the samples along each shadow ray.
template<bool overhead>
float cloud(Vec3 p, int layers) {
    float shape = overhead
        ? .04f+.71f*sample3(grain, p*.5f, 3)+.67f*sample3(grain, p, 7)
             +.58f*sample3(grain, p*2.f, 15)+.29f*sample3(grain, p*4.f, 31)
        : -.17f+1.26f*sample3(grain, p*.41f)
             +.73f*sample3(grain, p*1.12f)+.42f*sample3(grain, p*2.3f);
    p.z *= 2.06f;
    float h = shape-p.z;
    if (h<-.81f || h>1.35f) return h;
    Vec3 s = p*(overhead ? 16.f : 13.4f);
    float a = .46f;
    for (int i = 0; i<layers; i++) {
        h += a*sample3(puff, s);
        if (h<-a*1.19f || h>a*3.f) break;
        s = s*(overhead ? 2.f : 2.21f)+Vec3{37, 23, 14};
        a *= .519f;
    }
    return h;
}

Vec3 afterglow(float az) {
    return mix(Vec3{255, 184, 145}, Vec3{255, 232, 177}, .55f+.45f*cosf(2*(az+.34f)));
}

template<bool overhead>
Vec3 trace(Vec3 eye, Vec3 ray, Vec3 sun, float &d, float last) {
    Vec3 sum = {};
    float trans = 1;
    while (d < last && trans > .007f) {
        Vec3 p = eye+ray*d;
        float h = cloud<overhead>(p, 8);
        float step = max(.0018f, d*.00048f);
        if (h<0) {
            d += max(step, -h*.1f);
            continue;
        }
        float opacity = 1-expf(-step*51*sat(h*20));
        // Probe toward the low sun for warm direct light and up for cool
        // skylight. Coarser samples suffice for the distant occluders.
        float tau = 0, ao = 0;
        float r = .009f;
        for (int i = 0; i<8; i++) {
            tau += min(1.f, r*11)*sat(cloud<overhead>(p+sun*r, 6-i/2)*20+.17f);
            if (i>2) ao += sat(cloud<overhead>(p+Vec3{0, 0, r}, 4)*8+.3f);
            r *= 2.04f;
        }
        float beam = expf(-tau*1.03f);
        float sky = expf(-ao*.48f);
        float height = ramp(overhead ? -.79f : -.34f, .77f, p.z);
        Vec3 ambient = mix(Vec3{13, 27, 84}, Vec3{32, 65, 161}, sky)+Vec3{79, 28, 15}*height;
        Vec3 lit = ambient+Vec3{217, 108, 6}*(beam*(.06f+1.48f*height))+Vec3{25, 42, 11}*(beam*beam*height);
        sum = sum+lit*(opacity*trans);
        trans *= 1-opacity;
        d += step;
    }
    return sum+Vec3{40, 52, 119}*trans;
}

Vec3 deck(float az, float e) {
    // The half-turn wrap closes in world space at twice the azimuth.
    float x = cosf(2*az), y = sinf(2*az);
    Vec3 ray = {.5f*x, .5f*y, -tanf(e)};
    Vec3 sun = {.85f*x+.52f*y, .85f*y-.52f*x, .153f};
    Vec3 eye = {1.9f, .22f, 2.9f};
    float d = 1.6f/tanf(e), last = 4.6f/tanf(e);
    Vec3 sum = trace<false>(eye, ray, sun, d, last);
    float haze = 1-expf(-d*.021f);
    sum = mix(sum, Vec3{242, 137, 165}, haze*.81f);
    sum = mix(sum, Vec3{38, 50, 133}, .58f*ramp(.118f, .58f, e));
    return mix(sum, afterglow(az), max(expf(-e*52.f), ramp(.024f, .0f, e)));
}

// Wrap the horizontal lattice at each octave. Use successive depth slices
// for higher frequencies to avoid repeating the same patch across the sky.
float noise(float x, float y, int period) {
    int i = int(floorf(x)), j = int(floorf(y));
    float u = curve(frac(x)), v = curve(frac(y));
    auto line = [&](int j) {
        int a = i&(period-1), b = (i+1)&(period-1);
        return mix(grain[(a>>7)&mask][j&mask][a&mask], grain[(b>>7)&mask][j&mask][b&mask], u);
    };
    return mix(line(j), line(j+1), v);
}

float fbm(float x, float y, int freq, int oct, float decay = .57f) {
    float s = 0, amp = 1;
    for (int k = 0; k<oct; k++) {
        s += noise(x*freq, y*freq, freq)*amp;
        freq *= 2;
        x += .219f;
        y -= .173f;
        amp *= decay;
    }
    return s;
}

Vec3 night(float az, float e, float &stars) {
    float u = az/pi;
    Vec3 blue = Vec3{4, 10, 49} + Vec3{13, 58, 149}*expf(-e*5.4f);
    blue = blue+Vec3{37, 57, 82}*gauss((e-.065f)/.119f);
    blue = mix(blue, Vec3{253, 143, 165}, expf(-e*23));
    blue = mix(blue, afterglow(az), expf(-e*95));

    // Perturb the position of the star clouds and a narrower foreground
    // dust lane independently. Both cross the wrap at the same latitude.
    float v = e/pi;
    float air = fbm(u, v, 8, 5);
    float y = e-.407f+.184f*sinf(2.f*az-.34f)+.017f*air;
    float glow = gauss(y/.12f);
    float n = fbm(u, v+.211f, 32, 8, .69f);
    float x = u+.012f*air+.003f*n;
    float z = v+.007f*n;
    float neb = fbm(x, z, 16, 9, .67f);
    float knot = fbm(x, z+.377f, 64, 7, .71f);
    float dust = fbm(x+.013f, z, 32, 8, .68f);
    float lane = gauss((y+.012f+.018f*dust)/.029f);
    float clumps = sat(.52f+.39f*neb+.27f*n+.16f*knot);
    float gas = gauss((y-.019f*neb)/.081f)*clumps;
    float attenuation = 1-lane*(.5f+.45f*sat(.28f+.59f*dust));
    float heat = ramp(-.95f, .38f, fbm(u+.254f, .38f, 4, 4));
    Vec3 bands = Vec3{29, 35, 88}*(glow*(.68f+.38f*air))
            +mix(Vec3{29, 78, 107}, Vec3{187, 97, 127}, heat)*gas
            +Vec3{119, 84, 47}*(gas*gas*sat(knot));
    float arc = gauss((y-.081f+.023f*neb)/.037f);
    bands = bands+Vec3{7, 87, 109}*(arc*sat(n+.34f*knot)*sat(.31f-air));
    float fade = ramp(.12f, .24f, e)*ramp(.67f, .52f, e);
    blue = blue+bands*(attenuation*fade);
    stars = fade*(.058f+glow*.116f+gas*attenuation*.66f);

    // Cirrus filaments carried by the wind high above the cloud deck.
    if (e<.32f) {
        float t = v*.64f+.0018f*air+.00025f*n+(.004f+v*.1f)*cosf(4*az);
        float w = fbm(u+t*5, t*20, 16, 8, .67f);
        float thickness = ramp(.57f, 1.45f, w+.21f*air)*ramp(.01f, .046f, e)*ramp(.26f, .045f, e);
        blue = mix(blue, Vec3{255, 148, 154}, .8f*thickness);
    }
    return blue;
}

} // namespace

int main(int argc, char **argv) {
    prepare();
    if (argc == 2 && std::strcmp(argv[1], "--clouds") == 0) {
        // Orthographic view of the lower bank. A low sun picks out the
        // crests through blue haze below the waterfalls.
        constexpr int size = 3072;
        std::vector<Vec3> pixels(size * size);
        #pragma omp parallel for schedule(dynamic, 1)
        for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) {
            float d = 1.6f;
            Vec3 eye = {(x+.5f)*8/size, (y+.5f)*8/size, 2.9f};
            Vec3 lit = trace<true>(eye, {0,0,-1}, {.8f,-.6f,.29f}, d, 4.6f);
            pixels[y*size+x] = mix(lit, Vec3{59, 79, 164}, .58f);
        }
        printf("P6\n%d %d\n255\n", size, size);
        for (Vec3 v : pixels) for (float c : {v.x, v.y, v.z})
            putchar(int(clamp(c+uniform(), 0.f, 255.f)));
        return 0;
    }
    constexpr int W = 8192, H = W * 13 / 32;
    constexpr int horizon = W * 7 / 32;
    std::vector<Vec3> pixels(H * W);
    std::vector<float> weights(horizon * W);
    #pragma omp parallel for schedule(dynamic, 1)
    for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
        float e = (horizon-j-.5f)*pi/W;
        float a = ((i+.5f)/W-.5f)*pi;
        int p = j*W+i;
        pixels[p] = e > 0 ? night(a, e, weights[p]) : deck(a, -e);
    }
    // Cluster faint stars along the arm. Wrap each point spread across the seam.
    for (int k = 0; k<W*horizon/10; k++) {
        int x = int(uniform()*W), y = int(uniform()*horizon);
        float strength = weights[y*W+x];
        if (strength == 0) continue;
        if (uniform()>strength) continue;
        float light = powf(uniform(), 4);
        Vec3 tint = mix(Vec3{.7f, .82f, 1}, Vec3{1, .79f, .62f}, powf(uniform(), 3));
        float scale = uniform();
        for (int j = -2; j<=2; j++) for (int i = -2; i<=2; i++) {
            if (y+j < 0 || y+j >= H) continue;
            int p = (y+j)*W+((x+i+W)%W);
            pixels[p] = pixels[p]+tint*((26+light*193)*expf(-(i*i+j*j)/(.37f+.46f*scale)));
        }
    }
    // Dither at export so quantizing the twilight gradient preserves its color.
    printf("P6\n%d %d\n255\n", W, H);
    for (Vec3 v : pixels) for (float c : {v.x, v.y, v.z})
        putchar(int(clamp(c+uniform(), 0.f, 255.f)));
}
