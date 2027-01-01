# PetKeepers web

Web client of **PetKeepers**, a platform for veterinary clinical records, developed as a Bachelor's thesis (Software Engineering, FIB, UPC).

Owners keep the clinical history of their pets in one place and decide which veterinarians and clinics can see it or write in it. Veterinarians see the pets shared with them, add and edit entries, and manage their clinic. Everyone can search the clinic directory and chat about a shared pet.

- Live app: <https://dct-tfg.github.io/FrontEndTFG/>
- Backend and API documentation: [Dct-TFG/BackEndTFG](https://github.com/Dct-TFG/BackEndTFG)

The API runs on Render's free plan, so the first request after a while without traffic can take about a minute.

## Features

- Landing page with sign-in and registration as an owner or a veterinarian, and password recovery.
- **Owner dashboard**: pets with photo, recent entries, access management (view-only or edit, per veterinarian or clinic), deletion of a pet and account deletion.
- **Veterinarian dashboard**: pets shared with them, assignment of pets to the clinic team, and the "My clinic" section (claims, invitations, members and roles).
- **Pet page**, shared by both roles: profile with dog and cat data, clinical history with attachments, filter by entry type, edit history and access to the chat.
- **Clinic directory** with search, filters, list and map views (Leaflet with OpenStreetMap tiles) and verified reviews.
- **Messages**: real-time chat between an owner and a veterinarian, using Cloud Firestore.
- **Platform administration**: review of clinic claims.
- Spanish, Catalan and English, and a layout for desktop and mobile browsers.

## Tech stack

| Area | Technology |
|---|---|
| Framework | Angular 22 (standalone components, signals) |
| Translations | ngx-translate, files in [`public/i18n`](public/i18n) |
| Styles | Bootstrap 5 and component CSS |
| Font | Lato, served by the app itself from [`public/fonts`](public/fonts) (SIL Open Font License) |
| Authentication and chat | Firebase JS SDK (Authentication and Firestore) |
| Maps | Leaflet with OpenStreetMap tiles |
| Unit tests | Vitest |
| End-to-end tests | Playwright with the Firebase emulators |

## Project structure

```
src/app/
  app.*              landing page, sign-in and registration
  mainPage/          dashboard shell (header, navigation, footer)
    sections/        owner and veterinarian home, "My clinic"
    pet-page/        pet page, profile and clinical history
    pet-access/      access management dialog
    clinics/         clinic membership, assignments and administration
    directory/       clinic directory, map and clinic page
    messages/        chat
    account/         account deletion dialog
  services/          HTTP and Firebase services
  shared/            helpers shared by several components
src/environments/    API URL and Firebase emulators per configuration
e2e/                 Playwright tests
```

## Running locally

Requirements: Node.js 22 or later, and the backend running on <http://localhost:3000> (see the backend README).

```bash
npm ci
npm start
```

Open <http://localhost:4200>. The API URL for each configuration is in [`src/environments`](src/environments), and the Firebase project is configured in [`src/app/firebase.config.ts`](src/app/firebase.config.ts).

## Tests

```bash
npm test         # unit tests with Vitest
npm run e2e      # end-to-end tests with Playwright
```

The end-to-end tests run the whole platform on the local machine. Playwright starts three servers by itself:

1. The Firebase emulators for Authentication and Firestore. They need Java 21 or later.
2. The backend on port 3100, with its own local database. By default it is expected in `../BackEndTFG`; set `E2E_BACKEND_DIR` if it is somewhere else.
3. This app on port 4300, built with the `e2e` configuration so that it uses the emulators.

Before the first run, start the backend's Docker database and install the browser with `npx playwright install chromium`.

The tests cover two flows in the browser:
- An owner shares a pet with a veterinarian, the veterinarian writes an entry, and the owner revokes the access.
- Both users delete their accounts, and the veterinarian's entry stays in the history without the author's name.

## Deployment

Every push to `master` publishes the app on GitHub Pages with the workflow in [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml):

- The repository variable `API_URL` sets the backend URL of the production build.
- The app is built with the base path `/FrontEndTFG/` (`npm run build:pages`).
- The app uses hash-based routes (for example `#/home`), so direct links to any page work on GitHub Pages without any server configuration.

The domain of the published app must be among the *Authorized domains* of Firebase Authentication.

## Data sources

Map tiles and clinic data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
