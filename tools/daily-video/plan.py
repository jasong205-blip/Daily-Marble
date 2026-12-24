"""Picks the format for a flexible video slot from what's working on YouTube (summary.json from ytstats.py).
   Formats that get watched get picked more often; every format keeps a fair chance, and one that has never been
   tried gets a generous one, so the channel keeps testing new things instead of repeating one winner.
   Rules: noon and pm never get the same format on a day, and at most one of them is a colour race (8 PM is always one).
     python3 plan.py <noon|pm> <YYYY-MM-DD> [summary.json]   -> prints the format"""
import json, sys, random
slot, day = sys.argv[1], sys.argv[2]
try: S = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
except Exception: S = {}
W = S.get('weights', {})
KIND = {'pick': 'color', 'pov': 'pov', 'swarm': 'swarm', 'finish': 'finish', 'devlog': 'devlog'}
# devlog left the 3 PM choices: median ~240 views, ~4 at 24 h, against ~1,000 for colour races (analytics, Dec 20)
# country (Dec 22 and 23) is gone too: it was an animation, not players' runs, and only the description said so. Races in videos are real (cup.SCRIPTED)
CANDS = {'noon': ['pick', 'pov', 'swarm', 'finish'], 'pm': ['pick', 'pov', 'swarm', 'finish']}
NEW = 0.6   # weight for a format YouTube has never seen from us: try it

def choose(sl, avoid=()):
    c = [f for f in CANDS[sl] if f not in avoid]
    w = [W.get(KIND[f], NEW) for f in c]
    return random.Random(f'{day}-{sl}').choices(c, weights=w)[0]

noon = choose('noon')
pm = choose('pm', avoid=(noon,) + (('pick',) if noon == 'pick' else ()))
print(noon if slot == 'noon' else pm)
