# Guardy Booking

Application web pour réserver une garderie pour **un ou plusieurs enfants** en une seule demande.

En ligne : https://guardy-booking.vercel.app (documentation de l'API : `/api/docs`).

## Lancer le projet

Prérequis : Docker Desktop.

```bash
cp .env.example .env
docker compose up --build
```

| Adresse | Contenu |
|---|---|
| http://localhost:8080 | Application |
| http://localhost:8080/api/docs | Documentation de l'API (Swagger) |
| http://localhost:9000 | SonarQube, s'il est lancé |

Sous Windows (invite de commandes), remplacez `cp` par `copy`.

## Comptes de démonstration

Mot de passe en local : `demo1234`. En ligne, c'est la valeur de `DEMO_PASSWORD`. Les données sont fictives.

| Rôle | E-mail |
|---|---|
| Parent | parent@demo.ma |
| Garderie | garderie1@demo.ma à garderie4@demo.ma |
| Administrateur | admin@demo.ma |

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `POSTGRES_PASSWORD` | Mot de passe de la base (obligatoire) |
| `COOKIE_SECURE` | `true` seulement en HTTPS |
| `DEMO_PASSWORD` | Mot de passe des comptes de démonstration, à définir pour un site public |
| `DATABASE_URL` | Adresse de la base, pour lancer l'API sans Docker |

## Mise en ligne sur Vercel

1. Importez ce dépôt dans Vercel, sans changer les réglages de build.
2. Ajoutez une base PostgreSQL (Storage, puis Neon). Vercel crée `DATABASE_URL`.
3. Ajoutez la variable `DEMO_PASSWORD`, puis déployez.

Le build crée les tables et les données de démonstration dans la base.

## Organisation du code

```
backend/
  db/migrations/   tables de la base
  db/seed.js       données de démonstration
  src/auth.js      comptes, sessions et rôles
  src/catalog.js   enfants, garderies, tableau de bord
  src/bookings.js  réservation, suivi et paiement de test
  src/rules.js     dates et âges
  tests/           tests unitaires et d'intégration
frontend/
  src/             pages React
api/index.js       entrée de l'API sur Vercel
.github/workflows/ci.yml   pipeline CI/CD
.github/sonar.sh           analyse SonarQube du pipeline
```

## Choix techniques

- **React** pour l'interface, **Node.js/Express** pour l'API, **PostgreSQL** pour la base.
- **Pas de surréservation :** chaque réservation est une transaction qui verrouille la garderie. Deux demandes simultanées passent donc l'une après l'autre.
- **Tout ou rien :** s'il manque une place pour un enfant, aucun enfant n'est réservé.
- **Connexion :** le navigateur garde un jeton dans un cookie `httpOnly`. La base ne garde que l'empreinte du jeton et du mot de passe.
- **Paiement simulé :** aucune carte et aucun argent réel.

## Tests

Il faut une base PostgreSQL de test, vidée à chaque test. Son adresse doit contenir le mot `test`.

```bash
docker run -d --name guardy-test -p 5433:5432 -e POSTGRES_USER=guardy -e POSTGRES_PASSWORD=guardy -e POSTGRES_DB=guardy_test postgres:17-alpine
cd backend
npm ci
DATABASE_URL=postgres://guardy:guardy@localhost:5433/guardy_test npm run test:coverage
cd ../frontend
npm ci
npm run test:coverage
```

Sous PowerShell : `$env:DATABASE_URL="postgres://guardy:guardy@localhost:5433/guardy_test"; npm run test:coverage`

## SonarQube

À chaque Pull Request, le pipeline lance un SonarQube temporaire (`.github/sonar.sh`). Il échoue si le Quality Gate échoue, et le résumé affiche les indicateurs. SonarQube Cloud analyse aussi le dépôt : https://sonarcloud.io/project/overview?id=HachkiChouaib_guardy-booking

Pour l'utiliser en local :

```bash
docker compose --profile qualite up -d sonarqube
```

Ouvrez http://localhost:9000 (admin / admin), créez un projet avec la clé `guardy-booking`, générez un jeton, puis :

```bash
npx @sonar/scan -Dsonar.host.url=http://localhost:9000 -Dsonar.token=VOTRE_JETON
```

## Limites actuelles

Une réservation concerne une seule journée. Les garderies sont créées par les données de démonstration. Il n'y a pas d'e-mails.
