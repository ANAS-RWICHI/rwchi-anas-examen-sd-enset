# Examen Systèmes Distribués – Gestion des virements bancaires

Application micro-services (Spring Boot 3.5, Spring Cloud 2025.0, Axon Framework / CQRS + Event Sourcing, Angular 22) permettant de gérer des bénéficiaires et des virements, avec un assistant qui consulte les données via le protocole MCP.

## Architecture

| Service | Port | Rôle |
|---|---|---|
| `discovery-service` | 8761 | Annuaire Eureka |
| `config-service` | 8888 | Spring Cloud Config (configuration centralisée dans `config/`) |
| `gateway-service` | 8090 | Spring Cloud Gateway : routes `/api/beneficiaries`, `/api/transfers`, `/api/chat` |
| `beneficiary-service` | 8081 | Bénéficiaires (CQRS / Axon, projection H2) + serveur MCP `list_beneficiaries` |
| `transfer-service` | 8082 | Virements (CQRS / Axon, projection H2) + serveur MCP `list_transfers` |
| `chat-bot-service` | – | Assistant : client MCP, mode local ou modèle OpenAI |
| `axon-server` | 8024 | Event store et bus de commandes/événements |
| `frontend` | 4200 | Interface Angular servie par Nginx |

```
Angular ──► Gateway ──► beneficiary-service ─┐
                   ├──► transfer-service ────┼──► Axon Server
                   └──► chat-bot-service ──MCP──► beneficiary / transfer
          Eureka (découverte) · Config Server (configuration)
```

## Règles métier

- **Bénéficiaire** : nom, prénom et type (`PHYSICAL` / `LEGAL`) obligatoires ; RIB de 24 chiffres.
- **Virement** : bénéficiaire, compte source, date et type (`NORMAL` / `INSTANT`) obligatoires ; montant strictement supérieur à 100 DH ; solde simulé de 10 000 DH.
- **Statut** : un virement naît `PENDING` et ne peut passer qu'une fois vers `EXECUTED`, `REJECTED` ou `CANCELED`.
- Toute violation renvoie **HTTP 422**.

## API (via la Gateway `http://localhost:8090`)

| Méthode | Chemin | Description |
|---|---|---|
| `POST` | `/api/beneficiaries` | Créer un bénéficiaire |
| `GET` | `/api/beneficiaries` | Lister les bénéficiaires |
| `POST` | `/api/transfers` | Créer un virement |
| `GET` | `/api/transfers` | Lister les virements |
| `PATCH` | `/api/transfers/{id}/status` | Changer le statut d'un virement |
| `POST` | `/api/chat` | Poser une question à l'assistant (`{"message": "..."}`) |

## Lancement

Prérequis : Docker et Docker Compose.

```bash
docker compose up --build
```

- Interface : http://localhost:4200
- Gateway : http://localhost:8090
- Eureka : http://localhost:8761
- Axon Server : http://localhost:8024

Pour activer l'assistant avec un modèle, définir `OPENAI_API_KEY` et `OPENAI_MODEL` (sinon il fonctionne en mode local).

## Tests

```bash
mvn verify                       # tests unitaires des agrégats Axon
cd frontend && npm ci && npm run build
pwsh -File scripts/smoke.ps1     # scénario de bout en bout (stack démarrée)
```

La CI GitHub Actions (`.github/workflows/ci.yaml`) compile et teste le projet à chaque push ; un déclenchement manuel lance aussi le déploiement Docker et le test de bout en bout.

## Résultats

Voir `evidence/` : captures du parcours Angular et de l'assistant MCP, et `results.txt`.

## Auteur

Anas Rwichi – ENSET
