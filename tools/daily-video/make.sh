#!/bin/bash
# Makes the video for one place in the schedule: tries the formats in order until one is really there. Never publishes anything.
#   bash make.sh "couch,swarm" RACE_DAY OUTFOLDER      needs ffmpeg, node with playwright, the fonts and the supabase client; SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for real races; KOKORO_DIR for voices
set -uo pipefail
cd "$(dirname "$0")/../.."; R=$PWD; H=tools/daily-video/studio; IFS=, read -ra F <<< "$1"; export DAY=$2; TO=$(realpath -m "$3"); mkdir -p "$TO"; [ -n "${KOKORO_DIR:-}" ] && export KOKORO_DIR=$(realpath "$KOKORO_DIR"); [ -n "${CB_DIR:-}" ] && export CB_DIR=$(realpath "$CB_DIR")
three() { [ -n "${LOCAL_THREE:-}" ] || { npm i --no-save three@0.128.0 >/dev/null 2>&1; export LOCAL_THREE=$R/node_modules/three/build/three.min.js; }; }
take() { cp "$1" "$TO/video.mp4" && cp "$2" "$TO/meta.json"; }                                             # video, meta
film() { local P=() p; STILLS=0.5 node $H/film.js $1 || return 1; for i in 0 1; do PART=$i/2 node $H/film.js $1 & P+=($!); done; for p in "${P[@]}"; do wait $p || return 1; done; JOIN=1 node $H/film.js $1; }
one() { set -e; case $1 in
  pick|finish|pov|swarm) rm -rf out/original*; FORMAT=$1 NAMES=approved LIVE=0 OUTN=original node tools/daily-video/viral.js; python3 - "$1" <<'P'
import json,sys;m=json.load(open('out/original.json'));assert not m.get('skip'),m;assert m.get('format') not in('drop','secret','country','devlog'),'a scripted race'
P
    take out/original.mp4 out/original.json;;
  studio-pick|studio-story) three; O=$R/out/st-$1; rm -rf "$O"; mkdir -p "$O"; K=pick; [ $1 = studio-story ] && K=duel,hunt; OUT=$O ONE=1 node $H/studio.js --only $K; K=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))[0])" "$O/order.json"); take "$O/$K.mp4" "$O/$K.json";;
  soclose|twoways|perfect|pickone|corner|duel|comeback|guess|pauseit) three; O=$R/out/reel-$1-$DAY; rm -rf "$O"; mkdir -p "$O"; export OUT=$O; node $H/reel.js $1 && [ -s "$O/$1.mp4" ] || { [ $? = 3 ] && exit 3; exit 1; }; take "$O/$1.mp4" "$O/$1.json";;
  today|cut|beat) three; O=$R/out/st-$1; rm -rf "$O"; mkdir -p "$O"; OUT=$O node $H/studio.js --only $1; [ -s "$O/$1.mp4" ]; take "$O/$1.mp4" "$O/$1.json";;
  couch) three; O=$R/out/couch; rm -rf "$O"; mkdir -p "$O/film"; OUT=$O node $H/studio.js --couch; [ -f "$O/couch.mp4" ]
    ( export FACTS=$O/couch-where.json OUT=$O/film N=${N:-5} Q=${Q:-1.4}; film $H/episodes/sofa.js )
    python3 -c "import json,sys;j=json.load(open(sys.argv[1]));j['end']=True;json.dump(j,open(sys.argv[2],'w'))" "$O/couch-where.json" "$O/end.json"; FACTS=$O/end.json OUT=$O/film N=${N:-5} Q=${Q:-1.25} node $H/film.js $H/episodes/sofa.js
    read -r SONG C1 C2 < <(python3 - <<'P'
import json,re,datetime,os
L=[q for q in json.loads(re.search(r'const SONGS=(\[\[.*?\]\]);',open('game/index.html',encoding='utf-8').read())[1]) if q[5] and len(q)>8];q=L[datetime.date.fromisoformat(os.environ['DAY']).toordinal()%len(L)];c=[x+.1 for x in q[5]];a=next((x for x in c if x>=5),c[0]+q[4]);print(f'site/music/{q[0]}.mp3',round(a,3),round(c[-1],3))
P
); python3 $H/couch_join.py "$O/couch.mp4" "$O/couch-mix.wav.json" "$O/couch-where.json" "$O/film" "$SONG" "$C1" "$C2" "$O/final.mp4"; take "$O/final.mp4" "$O/couch.json";;
  *) echo "$1 is not filmed here"; false;;
  esac; }
# The new places (their lists hold the stories of tales.js) count from the day of the video: races of the day before, or of the day itself with @today. The older lists give the day of the races
LAST=$2; NEWER=0; case ",$1," in *,soclose,*|*,twoways,*|*,perfect*|*,pickone,*|*,guess,*|*,corner,*|*,duel,*|*,comeback,*|*,pauseit,*) NEWER=1; LAST=$(date -d "$2 -1 day" +%F);; esac; NONE=$NEWER
for q in "${F[@]}"; do f=${q%@today}; export DAY=$LAST; [ "$q" = "$f" ] || export DAY=$2; echo "== $f for $DAY"; ( one $f ); X=$?; [ $X = 3 ] || NONE=0; if [ $X = 0 ] && [ -s "$TO/video.mp4" ] && [ -s "$TO/meta.json" ]; then python3 - "$TO/meta.json" "$f" <<'P'
import json,sys;p,f=sys.argv[1:];m=json.load(open(p));m['format']={'studio-pick':'studio-pick'}.get(f) or (m.get('format') if f=='studio-story' else f);m['made']=f;json.dump(m,open(p,'w'),indent=1)
P
  echo "made $f"; exit 0; fi; echo "-- $f did not work, trying the next"; rm -f "$TO"/*; done; if [ $NONE = 1 ]; then echo "no story good enough today" | tee "$TO/none.txt"; exit 0; fi; echo "nothing could be made"; exit 1
