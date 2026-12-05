// Calls a step makes into the page's flow: moving between steps, loading an example, reading with AI,
// filling the facts form. The modules that own them fill these in when they load, so a step can make the
// call without importing its caller back.
export const nav: {
  goTo: (step: number, focus?: boolean, keep?: boolean, push?: boolean) => void;
  renderStepper: () => void;
  runAiRead: () => Promise<void>;
  loadDemo: (id: string) => void;
  syncForm: () => void;
} = {
  goTo: () => {},
  renderStepper: () => {},
  runAiRead: async () => {},
  loadDemo: () => {},
  syncForm: () => {},
};
