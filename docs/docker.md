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
3. Copy these from the prototype into that copy:
   - client/ and server/
   - package.json and package-lock.json
   - dev.db
4. Do not commit these files.

Until they are there, ./prototype start and docker compose up
stop and name what is missing.

## Run it

From the project folder:

    ./prototype start

It builds, starts, waits until ready, and prints the address.
Open the address in your browser. The port is 8080.
It opens to your computer only, not to your network.

Other commands:

    ./prototype status       what runs, and from what code
    ./prototype check        test that it works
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
- "port is already in use": pick a free port, shown above.
- Build cannot download: check your internet connection.
- Page loads, map background blank: no internet, or OpenFreeMap
  is down. The list and search still work.
- "Saved data has the wrong layout": back up, then reset-data.

## Staging

The same image runs in staging.
Local builds tag circular-economy:local.
CI builds main once and tags sha-<commit> and staging.
There is no latest tag. Why: latest hides what runs.
Publishing the image is step two. It waits for a seed data check
and a named staging owner.
