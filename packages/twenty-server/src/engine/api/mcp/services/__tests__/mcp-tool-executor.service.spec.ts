import { McpToolExecutorService } from 'src/engine/api/mcp/services/mcp-tool-executor.service';
import { type McpToolSet } from 'src/engine/api/mcp/types/mcp-tool-set.type';
import { type MetricsService } from 'src/engine/core-modules/metrics/metrics.service';

const buildToolSet = (result: unknown): McpToolSet => ({
  open_session: {
    execute: async () => result,
    annotations: {},
  } as unknown as McpToolSet[string],
});

const callTool = (
  result: unknown,
  resultDelivery?: 'model' | 'view' | 'modelAndView',
) =>
  new McpToolExecutorService({
    incrementCounterBy: jest.fn(),
    recordHistogram: jest.fn(),
  } as unknown as MetricsService).handleToolCall({
    toolSet: buildToolSet(result),
    toolName: 'open_session',
    toolArguments: {},
    resultDelivery,
  });

describe('McpToolExecutorService.handleToolCall', () => {
  it('should give the model the result as text only by default', async () => {
    const callResult = await callTool({ rows: 3 });

    expect(callResult.content).toEqual([{ type: 'text', text: '{"rows":3}' }]);
    expect(callResult.structuredContent).toBeUndefined();
  });

  it('should give the result to both the model and the view', async () => {
    const callResult = await callTool({ rows: 3 }, 'modelAndView');

    expect(callResult.content).toEqual([{ type: 'text', text: '{"rows":3}' }]);
    expect(callResult.structuredContent).toEqual({ rows: 3 });
  });

  it('should keep a result only the view reads out of the text content', async () => {
    const callResult = await callTool({ token: 'secret-token' }, 'view');

    expect(JSON.stringify(callResult.content)).not.toContain('secret-token');
    expect(callResult.structuredContent).toEqual({ token: 'secret-token' });
  });

  it('should still describe a failure in the text content', async () => {
    const callResult = await callTool(
      { success: false, error: 'Front component not found' },
      'view',
    );

    expect(callResult.isError).toBe(true);
    expect(JSON.stringify(callResult.content)).toContain(
      'Front component not found',
    );
  });
});
