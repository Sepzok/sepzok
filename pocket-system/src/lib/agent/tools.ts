import type { AgentToolName, ExecuteToolOptions, ToolCall, ToolResult, WorkspaceState } from './tools/types.ts'
import {
  execDeleteFile,
  execEditFile,
  execGrepFile,
  execListFiles,
  execReadFile,
  execWriteFile,
} from './tools/execute/fileTools.ts'
import {
  execProjectAwareDeleteFile,
  execProjectAwareEditFile,
  execProjectAwareGrepFile,
  execProjectAwareListFiles,
  execProjectAwareReadFile,
  execProjectAwareWriteFile,
  execRenameFile,
  execRunCommand,
  execShowDiff,
} from './tools/execute/projectTools.ts'
import {
  execEnsureArtMedia,
  execEnsureAssetModule,
  execListAgentWorkflows,
  execListArtMedia,
  execListAssetKits,
  execListInstalledApps,
  execListOfficialTemplates,
  execExploreReadonly,
  execListPlatformExamples,
  execReadAgentWorkflow,
  execReadHarnessRule,
  execReadOfficialTemplateFile,
  execReadPlatformExample,
  execReadAppHistory,
  execSearchAppHistory,
  execSearchHarnessRules,
  execSummarizeInstalledApp,
} from './tools/execute/catalogTools.ts'
import {
  execInstallGeneratedSprite,
  execSpriteBuild,
  execSpriteEdit,
} from './tools/execute/drawTools.ts'
import {
  execUpdateCreatePlan,
  execUpdateAppSpec,
  execUpdateTaskBrief,
} from './tools/execute/planTools.ts'
import {
  execAskUser,
  execCheckPreview,
  execFinish,
  execRunTests,
} from './tools/execute/gateTools.ts'
import {
  execAdoptIdea,
  execSuggestIdea,
  execUpdateIdea,
} from './tools/execute/createImTools.ts'
import {
  ideaDiscussWriteBlockMessage,
  ideaDiscussWriteHeldMessage,
  shouldBlockIdeaDiscussWrites,
} from '../studio/ideaDiscuss.ts'
import { waitingForCreatePlanConfirm } from '../studio/createPlanChatConfirm.ts'
import {
  editionRewriteWriteHeldMessage,
  openPlanEditionBeforeAppWrite,
  shouldHoldAppFileWriteForPlanEdition,
} from '../studio/createPlanWriteGate.ts'
import { execInteractPreview } from './tools/execute/previewInteractTools.ts'
import {
  execListIcons,
  execSearchIcons,
  execSetIcon,
  execSetMeta,
} from './tools/execute/metaTools.ts'
import {
  execCommitAppVersion,
  execListAppStorage,
  execListAppVersions,
  execReadAppStorage,
  execRestoreAppVersion,
  execRunDataMigration,
} from './tools/execute/appVersionTools.ts'
import { execRunDbMigration } from './tools/execute/appDbTools.ts'
import { execFetchWebPage } from './tools/execute/webPageTools.ts'
import { canonicalAgentToolName } from './tools/aliases.ts'

export { canonicalAgentToolName } from './tools/aliases.ts'

export type {
  AgentStudioMode,
  AgentToolName,
  AwaitingUserAsk,
  CreateWorkspaceOptions,
  ExecuteToolOptions,
  ToolCall,
  ToolResult,
  WorkspaceMeta,
  WorkspaceState,
} from './tools/types.ts'
export { TASK_BRIEF_MAX_CHARS } from './tools/types.ts'
export {
  AGENT_TOOLS,
  WORKSPACE_MUTATING_TOOLS,
  toolsForPack,
  toolsForStudioMode,
} from './tools/schemas.ts'
import {
  cleanPath,
  createWorkspace,
  formatFileRead,
  grepWorkspaceFiles,
  normalizeAcceptShareArg,
  normalizeRequestedCapabilitiesArg,
  workspacePathFromArgs,
} from './tools/workspace.ts'

export {
  cleanPath,
  createWorkspace,
  formatFileRead,
  grepWorkspaceFiles,
  normalizeAcceptShareArg,
  normalizeRequestedCapabilitiesArg,
  workspacePathFromArgs,
}
export {
  askUserCopyNeedsRewrite,
  finishGatesAllow,
  testsFinishBlockReason,
  normalizeAskUserOptions,
  normalizeAskUserThen,
} from './tools/execute/gateTools.ts'

export async function executeTool(
  workspace: WorkspaceState,
  rawCall: ToolCall,
  options?: ExecuteToolOptions,
): Promise<ToolResult> {
  const call: ToolCall = {
    ...rawCall,
    name: canonicalAgentToolName(rawCall.name),
  }
  const name = call.name as AgentToolName
  const platformOpts = { allowHeavy: options?.allowHeavyProjects === true }
  try {
    if (
      shouldBlockIdeaDiscussWrites({
        files: workspace.files,
        messages: options?.transcript ?? [],
        adoptedThisLoop: workspace.ideaDiscussAdopted,
        toolName: name,
        activeFlag: workspace.ideaDiscussActive,
        createPlan: workspace.meta.createPlan,
        harnessPackId: workspace.harnessPackId,
        path: workspacePathFromArgs(call.arguments),
        hostMakeFromPrompt: workspace.hostMakeFromPrompt,
      })
    ) {
      const loc = workspace.locale === 'en' ? 'en' : 'zh-CN'
      if (
        waitingForCreatePlanConfirm(workspace.files, workspace.meta.createPlan)
      ) {
        workspace.writeHeldForPlanStart = true
        return {
          toolCallId: call.id,
          name: call.name,
          content: ideaDiscussWriteHeldMessage(loc),
        }
      }
      return {
        toolCallId: call.id,
        name: call.name,
        content: ideaDiscussWriteBlockMessage(loc),
        isError: true,
      }
    }
    if (
      shouldHoldAppFileWriteForPlanEdition({
        toolName: name,
        path: workspacePathFromArgs(call.arguments),
        createPlan: workspace.meta.createPlan,
      })
    ) {
      const path = cleanPath(workspacePathFromArgs(call.arguments))
      if (name !== 'write_file' && !workspace.projectRootLabel?.trim() && !(path in workspace.files)) {
        throw new Error(`文件不存在：${path}`)
      }
      openPlanEditionBeforeAppWrite(workspace)
      if (!path.startsWith('tests/')) {
        workspace.pendingEditionWrites ??= new Set()
        workspace.pendingEditionWrites.add(path)
      }
      workspace.writeHeldForPlanStart = true
      const loc = workspace.locale === 'en' ? 'en' : 'zh-CN'
      return {
        toolCallId: call.id,
        name: call.name,
        content: editionRewriteWriteHeldMessage(loc),
      }
    }
    switch (name) {
      case 'list_files':
        return (
          (await execProjectAwareListFiles(workspace, call)) ??
          (await execListFiles(workspace, call))
        )
      case 'read_file':
        return (
          (await execProjectAwareReadFile(workspace, call)) ??
          (await execReadFile(workspace, call))
        )
      case 'grep_file':
        return (
          (await execProjectAwareGrepFile(workspace, call)) ??
          (await execGrepFile(workspace, call))
        )
      case 'explore_readonly':
        return await execExploreReadonly(workspace, call)
      case 'write_file':
        return (
          (await execProjectAwareWriteFile(workspace, call)) ??
          (await execWriteFile(workspace, call, options))
        )
      case 'edit_file':
        return (
          (await execProjectAwareEditFile(workspace, call)) ??
          (await execEditFile(workspace, call))
        )
      case 'delete_file':
        return (
          (await execProjectAwareDeleteFile(workspace, call)) ??
          (await execDeleteFile(workspace, call))
        )
      case 'rename_file':
        return await execRenameFile(workspace, call)
      case 'run_command':
        return await execRunCommand(workspace, call)
      case 'show_diff':
        return await execShowDiff(workspace, call)
      case 'set_meta':
        return await execSetMeta(workspace, call)
      case 'list_icons':
        return await execListIcons(workspace, call)
      case 'search_icons':
        return await execSearchIcons(workspace, call)
      case 'set_icon':
        return await execSetIcon(workspace, call)
      case 'list_platform_examples':
        return await execListPlatformExamples(workspace, call, platformOpts)
      case 'list_asset_kits':
        return await execListAssetKits(workspace, call)
      case 'ensure_asset_module':
        return await execEnsureAssetModule(workspace, call)
      case 'list_art_media':
        return await execListArtMedia(workspace, call)
      case 'ensure_art_media':
        return await execEnsureArtMedia(workspace, call)
      case 'sprite_build':
        return await execSpriteBuild(workspace, call)
      case 'sprite_edit':
        return await execSpriteEdit(workspace, call)
      case 'install_generated_sprite':
        return await execInstallGeneratedSprite(workspace, call)
      case 'read_platform_example':
        return await execReadPlatformExample(workspace, call, platformOpts)
      case 'list_agent_workflows':
        return await execListAgentWorkflows(workspace, call)
      case 'read_agent_workflow':
        return await execReadAgentWorkflow(workspace, call)
      case 'list_official_templates':
        return await execListOfficialTemplates(workspace, call, platformOpts)
      case 'read_official_template_file':
        return await execReadOfficialTemplateFile(workspace, call)
      case 'search_harness_rules':
        return await execSearchHarnessRules(workspace, call)
      case 'read_harness_rule':
        return await execReadHarnessRule(workspace, call)
      case 'list_direction_nodes':
      case 'expand_direction_node':
        throw new Error(
          workspace.locale === 'en'
            ? `${call.name} is only available through the Studio agent loop.`
            : `${call.name} 仅能通过创作 Agent 循环调用。`,
        )
      case 'search_app_history':
        return await execSearchAppHistory(workspace, call)
      case 'read_app_history':
        return await execReadAppHistory(workspace, call)
      case 'list_installed_apps':
        return await execListInstalledApps(workspace, call)
      case 'summarize_installed_app':
        return await execSummarizeInstalledApp(workspace, call)
      case 'list_app_storage':
        return await execListAppStorage(workspace, call)
      case 'read_app_storage':
        return await execReadAppStorage(workspace, call)
      case 'run_data_migration':
        return await execRunDataMigration(workspace, call)
      case 'run_db_migration':
        return await execRunDbMigration(workspace, call)
      case 'list_app_versions':
        return await execListAppVersions(workspace, call)
      case 'restore_app_version':
        return await execRestoreAppVersion(workspace, call)
      case 'commit_app_version':
        return await execCommitAppVersion(workspace, call)
      case 'fetch_web_page':
        return await execFetchWebPage(workspace, call, options)
      case 'update_task_brief':
        return await execUpdateTaskBrief(workspace, call)
      case 'update_create_plan':
        return execUpdateCreatePlan(workspace, call)
      case 'update_app_spec':
        return execUpdateAppSpec(workspace, call)
      case 'check_preview':
        return await execCheckPreview(workspace, call)
      case 'run_tests':
        return await execRunTests(workspace, call)
      case 'interact_preview':
        return await execInteractPreview(workspace, call)
      case 'ask_user':
        return await execAskUser(workspace, call)
      case 'suggest_idea':
        return await execSuggestIdea(workspace, call, options)
      case 'update_idea':
        return execUpdateIdea(workspace, call)
      case 'adopt_idea':
        return execAdoptIdea(workspace, call)
      case 'finish':
        return await execFinish(workspace, call)
      default:
        throw new Error(`未知工具：${call.name}`)
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}
