export interface Rule<TInput = unknown, TContext = unknown, TOutput = unknown> {
  name: string;
  when: (input: TInput, context: TContext) => boolean;
  then: (input: TInput, context: TContext) => TOutput;
}

export interface RuleResult<TOutput = unknown> {
  rule: string;
  matched: boolean;
  output?: TOutput;
}

export class RulesEngine<TInput, TContext> {
  constructor(private readonly rules: Array<Rule<TInput, TContext, unknown>>) {}

  run(input: TInput, context: TContext): RuleResult[] {
    return this.rules.map((rule) => {
      if (!rule.when(input, context)) {
        return {
          rule: rule.name,
          matched: false,
        };
      }

      return {
        rule: rule.name,
        matched: true,
        output: rule.then(input, context),
      };
    });
  }
}

export function runRules<TInput, TContext>(
  rules: Array<Rule<TInput, TContext, unknown>>,
  input: TInput,
  context: TContext,
): RuleResult[] {
  return new RulesEngine(rules).run(input, context);
}
