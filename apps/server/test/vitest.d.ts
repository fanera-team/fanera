declare module 'vitest' {
  // интерфейс, который описывает, какие данные можно передавать из globalSetup
  // в тесты через project.provide() и получать через inject()
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export {};
