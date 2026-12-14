# Pint Timer

A countdown timer that drains like a pint. Pick 5, 10, 25 or a custom number of
minutes, press Start, and the beer goes down with the time left. Plain HTML, CSS
and JavaScript, with no framework and no build step.

There are eight beers and six glasses. The names and artwork are original and
based on general beer styles; the project isn't affiliated with any brewery.

## Files

| File | What it does |
|---|---|
| `timer.js` | All the timer maths. No DOM code and no clock of its own |
| `timer.test.js` | Vitest tests for `timer.js` |
| `pour.js` | The timing of the pour: tilt in, hold, straighten while still pouring (pure maths, with tests) |
| `tilt.js` | Geometry for the tilted glass: how high beer sits for a given volume at any angle (pure maths, with tests) |
| `drinks.js` | Beer colours and glass shapes. Add new ones here |
| `app.js` | Draws the pint and wires up the controls |
| `deploy/` | Compose file and Nginx config for homelab-stack |

**Pour break:** switch it on (5, 10, 15 or a custom number of minutes) and the timer
becomes a study cycle. The glass drains while you study. When it is empty, a tap
lowers over the glass, which tips and is poured full for the whole break. The beer
level comes from the amount of beer in the tilted glass, so it rises steadily
instead of jumping. Near the end of the break the glass straightens while the
stream keeps running, and the tap lifts away as the last of it lands. Then you go
again, until you pause or reset. For example, 20 minutes of study with a 5 minute
break. The break always has to be shorter than the study time, so options that
don't fit are greyed out. With the break off, the glass just empties and stops.
With reduced motion turned on, the glass stays upright and the level just rises.

Your beer, glass and times are remembered in the browser (localStorage).

## Run it locally

ES modules need a web server, so opening `index.html` directly won't work:

    python -m http.server 8000

Then open http://localhost:8000. To run the tests:

    npm install
    npm test

GitHub Actions runs the same tests on every push.

## Deploy to homelab-stack

Same pattern as Typetest: a static `nginx:alpine` container built from the Git
URL and published on the Docker bridge only (`172.17.0.1:8094`).

1. Add a DNS record for `pint.teodorstoyanov.dev` pointing at the server.
2. In homelab-stack, copy `deploy/docker-compose.yml` to `pint/docker-compose.yml`
   and start it:

       cd pint && docker compose up -d --build

3. Get the certificate **before** adding the Nginx config. Nginx won't start if a
   config names a certificate that doesn't exist, which would take every site down:

       docker stop nginx
       sudo certbot certonly --standalone -d pint.teodorstoyanov.dev
       docker start nginx

4. Copy `deploy/pint.conf` to `nginx/conf.d/pint.conf`, then test and reload:

       docker exec nginx nginx -t
       docker exec nginx nginx -s reload

5. Add `cd pint && docker compose up -d && cd ..` to `up` in the homelab-stack
   Makefile, and the matching `down` line.

To redeploy after a change:

    cd pint && docker compose build --no-cache && docker compose up -d
