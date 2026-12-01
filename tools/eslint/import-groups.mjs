/**
 * Keeps import declarations in three groups: framework/runtime, external packages and project files.
 * The order inside a group is left to the author.
 */
const FRAMEWORK = /^(@angular\/|rxjs(\/|$)|electron(\/|$)|node:)/;

/** @param {string} source */
function groupOf(source) {
  if (source.startsWith('.')) return 2;
  return FRAMEWORK.test(source) ? 0 : 1;
}

const GROUP_NAMES = ['framework/runtime', 'external', 'project'];

/** @type {import('eslint').Rule.RuleModule} */
const importGroups = {
  meta: {
    type: 'layout',
    docs: { description: 'Order imports as framework/runtime, external, then project groups.' },
    messages: { order: 'Move this {{group}} import above the {{previous}} imports.' },
    schema: [],
  },
  create(context) {
    return {
      Program(program) {
        let highest = 0;
        for (const node of program.body) {
          if (node.type !== 'ImportDeclaration') continue;
          const group = groupOf(String(node.source.value));
          if (group < highest) {
            context.report({ node, messageId: 'order', data: { group: GROUP_NAMES[group], previous: GROUP_NAMES[highest] } });
          }
          highest = Math.max(highest, group);
        }
      },
    };
  },
};

export default { rules: { 'import-groups': importGroups } };
