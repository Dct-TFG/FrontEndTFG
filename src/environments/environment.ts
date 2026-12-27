export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000',
  firebaseEmulators: null as { auth: string; firestore: { host: string; port: number } } | null
};
