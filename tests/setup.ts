// React 18 richiede IS_REACT_ACT_ENVIRONMENT per usare act() nei test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
