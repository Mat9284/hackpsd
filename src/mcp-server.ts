import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListResourcesRequestSchema, ReadResourceRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createNewPsdWithUpdatedPsb } from './main.js';

interface UpdatePsdParams {
  originalPsdPath: string;
  newImagePath: string;
  outputPngPath: string;
}

const server = new Server({
  name: "psd-tool-server",
  version: "0.1.0",
}, {
  capabilities: {
    resources: {},
    tools: {
      "updatePsd": {
        description: "Updates a PSD file with a new image and outputs a PNG",
        parameters: {
          type: "object",
          properties: {
            originalPsdPath: {
              type: "string",
              description: "Path to the original PSD file"
            },
            newImagePath: {
              type: "string",
              description: "Path to the new image to insert"
            },
            outputPngPath: {
              type: "string",
              description: "Path where the output PNG should be saved"
            }
          },
          required: ["originalPsdPath", "newImagePath", "outputPngPath"]
        }
      }
    },
  },
});

function isUpdatePsdParams(params: unknown): params is UpdatePsdParams {
  if (typeof params !== 'object' || params === null) return false;
  const p = params as Record<string, unknown>;
  return (
    typeof p.originalPsdPath === 'string' &&
    typeof p.newImagePath === 'string' &&
    typeof p.outputPngPath === 'string'
  );
}

// Handle tool invocations
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { tool, arguments: params } = request.params;
  
  if (tool === "updatePsd") {
    if (!params || !isUpdatePsdParams(params)) {
      throw new Error('Invalid parameters for updatePsd tool');
    }

    try {
      await createNewPsdWithUpdatedPsb(
        params.originalPsdPath,
        params.newImagePath,
        params.outputPngPath
      );
      return {
        result: {
          success: true,
          message: `Successfully updated PSD and created PNG at ${params.outputPngPath}`
        }
      };
    } catch (error) {
      return {
        result: {
          success: false,
          message: error instanceof Error ? error.message : 'Unknown error occurred'
        }
      };
    }
  }
  
  throw new Error(`Unknown tool: ${tool}`);
});

// Required resource handlers
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return { resources: [] };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  throw new Error(`Unknown resource: ${request.params.uri}`);
});

// Start the server
const start = async () => {
  const transport = new StdioServerTransport();
  await server.connect(transport);
};

start().catch(console.error); 