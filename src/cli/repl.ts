import readline from 'readline';
import { tokenizeLine } from './args';
import { cliStore } from './store';

export async function startRepl(
  executeArgv: (argv: string[]) => Promise<number>
): Promise<number> {
  const buildPrompt = () => {
    const activeEnv = cliStore.getActiveEnvironment();
    return activeEnv ? `forticise [${activeEnv.name}]> ` : 'forticise> ';
  };

  process.stdout.write(
    'Forticise API Tester Interactive Shell\nType any command (e.g., "get https://jsonplaceholder.typicode.com/posts/1", "col list", "help", or "exit").\n\n'
  );

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: buildPrompt(),
  });

  rl.prompt();

  return new Promise<number>((resolve) => {
    rl.on('line', async (line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        rl.setPrompt(buildPrompt());
        rl.prompt();
        return;
      }
      if (trimmed === 'exit' || trimmed === 'quit' || trimmed === '.exit') {
        rl.close();
        return;
      }

      rl.pause();
      try {
        const argv = tokenizeLine(trimmed);
        await executeArgv(argv);
      } catch (err) {
        process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      } finally {
        rl.setPrompt(buildPrompt());
        rl.resume();
        rl.prompt();
      }
    });

    rl.on('close', () => {
      process.stdout.write('\n');
      resolve(0);
    });
  });
}
