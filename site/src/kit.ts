// The automatic-check kit: the facts, the questions and a ready-made GitHub Actions workflow in one zip,
// so the same check runs every week or month without anyone opening this page.
import type { BrandFacts } from '../../src/core/types.js';

/** The same workflow as examples/weekly-check.yml, kept in step with it by a test. */
export const WORKFLOW = `# Ask AI assistants your customers' questions every Monday and check the answers against your facts.
#
# To use it:
# 1. Copy this file to .github/workflows/fairanswer.yml in your own repository.
# 2. Add fairanswer/facts.json (see examples/software/facts.json) and fairanswer/questions.txt (one question
#    per line) to that repository.
# 3. Add any of ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY as repository secrets.
#
# The run fails when an answer has a must-fix problem, and the report is kept as a download on the run.
name: FairAnswer weekly check
on:
  schedule:
    - cron: '0 7 * * 1'
  workflow_dispatch:
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/checkout@v4
        with:
          repository: growth-marketer-builds/fairanswer
          # v0.2.0 is the latest published release. Each new release will be pinned here.
          ref: v0.2.0 # a release tag, so a change to FairAnswer never changes your results by surprise
          path: .fairanswer
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Build FairAnswer
        working-directory: .fairanswer
        run: npm ci && npm run build:cli
      - name: Ask the assistants
        env:
          ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}
          OPENAI_API_KEY: \${{ secrets.OPENAI_API_KEY }}
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
        run: node .fairanswer/dist/cli.js ask --facts fairanswer/facts.json --questions fairanswer/questions.txt --out answers.json
      - name: Check the answers
        run: node .fairanswer/dist/cli.js check --facts fairanswer/facts.json --answers answers.json --out report --fail-on high
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: fairanswer-report
          path: |
            answers.json
            report
`;

export function workflowFor(every: 'month' | 'week'): string {
  return every === 'month'
    ? WORKFLOW.replace(
        "# Ask AI assistants your customers' questions every Monday",
        "# Ask AI assistants your customers' questions on the first day of every month",
      )
        .replace('name: FairAnswer weekly check', 'name: FairAnswer monthly check')
        .replace("- cron: '0 7 * * 1'", "- cron: '0 7 1 * *'")
    : WORKFLOW;
}

const README = (n: string, every: 'month' | 'week') => `FairAnswer automatic check for ${n}

This kit asks AI assistants your questions every ${every} and checks the answers against your facts.

1. Put the fairanswer folder and the .github folder in a GitHub repository, private is fine.
2. In that repository, open Settings, then Secrets and variables, then Actions, and add any of
   ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY.
3. Open the Actions tab and run "FairAnswer ${every}ly check" once to try it.

A run fails when an answer has a must-fix problem, and GitHub emails you when that happens. The Word
report, spreadsheet and FAQ page are kept as a download on each run. To change the facts or the
questions later, edit fairanswer/facts.json and fairanswer/questions.txt, or save a new kit.
`;

export async function kitZip(facts: BrandFacts, questions: string[], every: 'month' | 'week'): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('fairanswer/facts.json', `${JSON.stringify(facts, null, 2)}\n`);
  zip.file('fairanswer/questions.txt', `${questions.join('\n')}\n`);
  // The kit already holds the facts and questions, so the workflow's own setup notes say only what is left to do.
  const setup = workflowFor(every).replace(
    /# To use it:\n[\s\S]*?# 3\. Add any of ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY as repository secrets\.\n/,
    '# Your facts and questions are in the fairanswer folder next to this kit. Add any of ' +
      'ANTHROPIC_API_KEY,\n# OPENAI_API_KEY and GEMINI_API_KEY as repository secrets, as ' +
      'README.txt explains.\n',
  );
  zip.file('.github/workflows/fairanswer.yml', setup);
  zip.file('README.txt', README(facts.name, every));
  return zip.generateAsync({ type: 'blob' });
}
