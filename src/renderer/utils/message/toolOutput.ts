/**
 * Tool-result payload unwrapping — the wire shape a completed tool part carries.
 *
 * MCP results arrive inside a `{ content, metadata }` envelope; AI-SDK builtin
 * results do not. Both the tool renderer and the citation resolver need the
 * payload with that envelope removed, and the resolver is reached from `utils/`
 * (export and copy resolve citations too), which may not import `components/`.
 * So the unwrapping lives here rather than beside the renderer.
 */

import { isMcpContentBlock } from '@shared/utils/mcp'

export type ToolType = 'mcp' | 'builtin' | 'provider'

export type ToolMetadata = {
  description?: string
  name?: string
  serverId?: string
  serverName?: string
  type?: ToolType
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isToolType(value: unknown): value is ToolType {
  return value === 'mcp' || value === 'builtin' || value === 'provider'
}

function isMcpContentArray(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.every(isMcpContentBlock)
}

export function extractOutputMetadata(output: unknown): { response: unknown; metadata?: ToolMetadata } {
  if (!isRecord(output)) return { response: output }

  const metadata = isRecord(output.metadata) ? output.metadata : undefined
  if ('content' in output || metadata) {
    const normalizedMeta: ToolMetadata | undefined = metadata
      ? {
          description: typeof metadata.description === 'string' ? metadata.description : undefined,
          name: typeof metadata.name === 'string' ? metadata.name : undefined,
          serverId: typeof metadata.serverId === 'string' ? metadata.serverId : undefined,
          serverName: typeof metadata.serverName === 'string' ? metadata.serverName : undefined,
          type: isToolType(metadata.type) ? metadata.type : undefined
        }
      : undefined
    const response = normalizedMeta?.type === 'mcp' && isMcpContentArray(output.content) ? output : output.content
    return { response, metadata: normalizedMeta }
  }

  return { response: output }
}

export function normalizeToolOutputResponse(output: unknown): unknown {
  return extractOutputMetadata(output).response
}

/**
 * Recover a structured payload when a runtime persists an MCP result as its
 * single JSON text block. Callers opt into this only where a structured JSON
 * contract is expected; mixed, non-text and malformed content stays untouched.
 */
export function normalizeSerializedMcpTextContent(output: unknown): unknown {
  const content = isMcpContentArray(output)
    ? output
    : isRecord(output) && isMcpContentArray(output.content)
      ? output.content
      : undefined
  if (content?.length !== 1) return output

  const block = content[0]
  if (!isRecord(block) || block.type !== 'text' || typeof block.text !== 'string') return output

  try {
    return JSON.parse(block.text)
  } catch {
    return output
  }
}
