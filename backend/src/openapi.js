const route = (tag, summary, body) => ({
  tags: [tag],
  summary,
  ...(body && { requestBody: { content: { 'application/json': { example: body } } } }),
  responses: { default: { description: 'Réponse JSON, ou { "error": "message" } en cas de refus' } },
});
const id = [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }];

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'Guardy Booking API', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/auth/register': { post: route('Comptes', 'Créer un compte parent', { name: 'Sara', email: 'sara@example.com', password: 'motdepasse' }) },
    '/auth/login': { post: route('Comptes', 'Se connecter', { email: 'parent@demo.ma', password: 'demo1234' }) },
    '/auth/logout': { post: route('Comptes', 'Se déconnecter') },
    '/auth/me': { get: route('Comptes', 'Utilisateur connecté') },
    '/children': {
      get: route('Enfants', 'Mes enfants'),
      post: route('Enfants', 'Ajouter un enfant', { first_name: 'Lina', birth_date: '2024-05-10' }),
    },
    '/nurseries': {
      get: {
        ...route('Garderies', 'Rechercher une garderie'),
        parameters: [
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'age_months', in: 'query', schema: { type: 'integer' } },
        ],
      },
    },
    '/nurseries/{id}': { parameters: id, get: route('Garderies', 'Fiche et places sur 14 jours') },
    '/bookings': {
      get: route('Réservations', 'Mes réservations, selon mon rôle'),
      post: route('Réservations', 'Réserver pour un ou plusieurs enfants', { nursery_id: 1, day: '2027-01-15', child_ids: [1, 2] }),
    },
    '/bookings/{id}/status': { parameters: id, patch: route('Réservations', 'Accepter, refuser ou annuler', { status: 'confirmee' }) },
    '/bookings/{id}/pay': { parameters: id, post: route('Réservations', 'Paiement simulé', { simulate: 'success' }) },
    '/admin/stats': { get: route('Administration', 'Indicateurs') },
  },
};
