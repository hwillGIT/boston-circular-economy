# Run the prototype with Docker

You get your own copy of the prototype on your computer.
It builds from the code in your folder.
Your latest edits are in the build.
The listing data is inside the image.
No account. No API key. No outside database.

One boundary, stated plainly.
The build needs the internet. It downloads the base image and packages.
Running needs the internet only for the map background.
The map background comes from OpenFreeMap.
All other parts run on your computer.

## First time: install Docker

Docker install needs admin rights on macOS and Windows.
If you do not have admin rights, ask the person who manages
your computer. There is no workaround in this project.

### macOS

1. Download Docker Desktop: https://www.docker.com/products/docker-desktop/
2. Open the download. Drag Docker to Applications.
3. Open Docker. Skip sign-in. No account is needed.
4. Wait until Docker says it is running.

### Windows

1. Download Docker Desktop: https://www.docker.com/products/docker-desktop/
2. Run the installer. Keep the WSL 2 option on.
3. Restart if the installer asks.
4. Open Docker Desktop. Skip sign-in. No account is needed.
5. Use Git Bash for the commands below. It comes with Git for Windows.
   Windows support is untested by the team so far.
   If a step fails, post the exact message in the team channel.

### Linux

Install Docker Engine and the Compose plugin with your
system package manager. Then add your user to the docker group,
or run the commands with sudo.

### Test the install

Run this in a terminal:

    docker --version
    docker compose version

Both must print a version. If one fails, Docker is not ready yet.

Licence note: Docker Desktop is free for personal use and for
small businesses. Large organisations may need a paid plan.
Check the Docker terms for your case.

## Add the prototype source

The image holds the local prototype. The repository does not.

1. Make a separate copy of this repository.
2. In that copy, delete the client/ and server/ folders.
3. Stop the prototype that you copy from.
4. Copy these from the prototype into that copy:
   - client/ and server/
   - package.json and package-lock.json
   - dev.db and dev.db-wal (copy dev.db-wal when it exists)
5. Do not commit these files.

dev.db-wal is the write-ahead log. It can hold every listing row.
The two files belong together.

## What the build checks

| Fault | What happens | Fix |
| --- | --- | --- |
| Source or dev.db is absent | ./prototype start and the image build stop | Copy the parts it names |
| The server imports a package the image lacks | The build stops and names it | Add it to "dependencies" in server/package.json, then update package-lock.json |
| The seed is damaged or holds no listings | The build stops | Copy dev.db and dev.db-wal again |
| The seed holds accounts or sessions | The build prints a warning | Keep that image on your computer |

The package supplies the server bundler. The image runs Node 24.
Files named .env and .npmrc stay out of the build.

## Run it

From the project folder:

    ./prototype start

It builds, starts, waits until ready, and prints the address.
Open the address in your browser. The port is 8080.
It opens to your computer only, not to your network.

The commands need curl. macOS and Git Bash include it.

The prototype starts again after a failure or a computer restart.
./prototype stop ends that.

Other commands:

    ./prototype status       what runs, and from what code
    ./prototype check        test the pages, the ping address and the listings
    ./prototype logs         what the prototype says
    ./prototype stop         stop it, keep your data
    ./prototype reset-data   back up your data, then start fresh

Port busy? Pick a free port:

    PROTOTYPE_PORT=8081 ./prototype start

Two copies on one computer need two folders and two ports.
Each folder keeps its own data.

## Your data

First start copies the seed data into a Docker volume.
The app writes only there.
Rebuilds never touch the volume. Your changes survive.
A new seed prints a notice. It never replaces your data.
Reset asks first, then stops the prototype and saves the data folder
to prototype-data-backup-<date>-<time>.tar in your folder.
It removes the data only after that file reads back.
If the backup fails, reset stops and your data stays.
The file holds account data. Do not share or commit it.

The built client answers any page address with status 200.
For this reason ./prototype check also counts the listings in the data.

### Restore a backup

On the last line of the restore command, name your backup file.
The command stops the prototype and unpacks the file beside the saved data.
It checks the database and its tables.
Only then does it replace the saved data.

    ./prototype stop &&
    docker compose run --rm --no-deps -T --entrypoint sh prototype -c '
      set -e
      cd /app/data
      # Puts the saved files back after an unfinished restore.
      # .aside holds some of them. .previous holds all of them,
      # so each file beside it comes from the backup.
      tidy() {
        if [ -d .previous ]; then
          for f in * .seed-sha256; do rm -rf "$f"; done
          mv .previous .aside
        fi
        if [ -d .aside ]; then
          for f in .aside/* .aside/.[!.]*; do [ ! -e "$f" ] || mv "$f" .; done
          rmdir .aside
        fi
        rm -rf .restore
      }
      tidy
      trap tidy EXIT
      mkdir .restore
      tar -C .restore -xf -
      test -s .restore/dev.db
      (cd /app/server && node -e "
        const Database = require(\"better-sqlite3\");
        const tables = (db) => db
          .prepare(\"select name from sqlite_master where type = ?\")
          .all(\"table\").map((row) => row.name)
          .filter((name) => !name.startsWith(\"sqlite_\"));
        const seed = new Database(\"/app/seed/dev.db\", { readonly: true });
        const db = new Database(\"/app/data/.restore/dev.db\");
        if (db.pragma(\"quick_check\", { simple: true }) !== \"ok\") {
          console.error(\"The backup database is damaged.\");
          process.exit(1);
        }
        const found = tables(db);
        const lacking = tables(seed).filter((name) => !found.includes(name));
        db.close();
        if (lacking.length) {
          console.error(\"The backup lacks these tables: \" + lacking.join(\", \"));
          process.exit(1);
        }
      ")
      mkdir .aside
      for f in * .[!.]*; do
        case "$f" in .aside | .restore) continue ;; esac
        [ ! -e "$f" ] || mv "$f" .aside/
      done
      mv .aside .previous
      for f in .restore/* .restore/.seed-sha256; do [ ! -e "$f" ] || mv "$f" .; done
      mv .previous .restore/previous
      echo "Backup restored."
    ' < prototype-data-backup-<date>-<time>.tar

The command ends with `Backup restored.` on success.
If the prototype does not stop, the restore does not start.
The backup must hold each table of the seed data in the image.
A restore that fails keeps your saved data.
If the command is cut off, run it again before `./prototype start`.
Then start the prototype:

    ./prototype start

## Edit, rebuild, refresh

Edit the code. Run ./prototype start again.
The build reuses unchanged layers, so code-only edits are fast.
Refresh the browser. There is no live reload and no mounted code.
Why: the image you test is the image staging runs.
Mounted code can make that claim false.

## Raw Docker commands

The plain command runs these under the surface:

    docker compose up --build -d     start
    docker compose down              stop, keep data
    docker compose ps                status
    docker compose logs -f           logs
    docker compose down -v           remove data (no backup)

## Errors, in plain words

- "Docker is not installed": do the install steps above.
- "Docker is installed but not running": open Docker Desktop.
- "curl is not installed": install curl.
- "port is already in use": pick a free port, shown above.
- Build cannot download: check your internet connection.
- Page loads, map background blank: no internet, or OpenFreeMap
  is down. The list and search still work.
- "Saved data has the wrong layout": run ./prototype reset-data.
- "The saved data cannot be read" or "cannot be written":
  run ./prototype reset-data. It backs up the data first.
- "The seed data could not be copied": free disk space.
- "A write-ahead log is in the data folder without its database":
  run ./prototype reset-data.
- "The database library cannot start" or "The image holds no seed data":
  run ./prototype start again. It builds the image again. Keep your data.

## Staging

The same image runs in staging.
Start it with an init process, so that stop is quick:
docker run --init. Compose sets this for you.
Each build runs on your computer and tags the image circular-economy:local.
Publishing the image is step two. It waits for a seed data check
and a named staging owner.
