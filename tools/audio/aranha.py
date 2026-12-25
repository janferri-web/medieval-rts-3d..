"""Sons da Aranha Ametista (sintese propria). Uso: python3 tools/audio/aranha.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sintese import *  # noqa

for i in range(1, 4):
    v = 1 + 0.1 * (i - 2)
    save(f"aranha_attack_{i}", mix(hiss(.5, .03, .14), rattle(.45, 45 * v, 900, 5000) * 1, growl(.5, 130 * v, 80, .03, .16)))
    save(f"aranha_pain_{i}", mix(hiss(.4, .01, .1, 2200, 9000), growl(.4, 420 * v, 180, .01, .1)))
    save(f"aranha_idle_{i}", mix(rattle(.9, 22 * v, 1200, 6000), hiss(.9, .3, .25) * 1))
    save(f"teia_{i}", mix(hiss(.35, .005, .07, 700, 5200), band(noise(.35), 100, 500) * env(int(.35 * R), .003, .05)))
    x = np.zeros(int(.9 * R))
    for f in rng.uniform(1700, 6200, 9):  # pedacos de vidro
        s = int(rng.uniform(0, .12) * R); t = np.arange(len(x) - s) / R
        x[s:] += np.sin(2 * np.pi * f * t) * np.exp(-t / rng.uniform(.05, .22)) * rng.uniform(.3, 1)
    save(f"cristal_{i}", mix(x, hiss(.5, .002, .06, 1500, 9000), growl(.5, 90, 45, .004, .12)))
for i in range(1, 3):
    save(f"aranha_alert_{i}", mix(hiss(1.5, .12, .5), rattle(1.4, 60, 700, 5000), growl(1.5, 95 + 20 * i, 60, .15, .5), growl(1.2, 620, 240, .08, .35)))
save("aranha_death_1", mix(hiss(2.0, .05, .6), growl(2.0, 520, 60, .03, .7), rattle(1.8, 30, 700, 4500)))
save("veneno_1", mix(hiss(.7, .02, .2, 500, 2600), rattle(.7, 30, 300, 1500)))
save("veneno_2", mix(hiss(.7, .02, .2, 400, 2200), rattle(.7, 24, 250, 1300)))
