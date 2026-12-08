package com.ayaantrix.collector.workspace.controller;
import com.ayaantrix.collector.workspace.service.*;
import com.ayaantrix.collector.workspace.dto.WorkspaceTeamDtos.*;
import com.ayaantrix.collector.workspace.dto.WorkspaceDtos;
import com.ayaantrix.collector.auth.dto.SessionResponses;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import java.util.*;
@RestController @RequestMapping(value="/api/v1",produces=MediaType.APPLICATION_JSON_VALUE)
public class WorkspaceTeamController {
 private final WorkspaceInvitationService invitations;private final WorkspaceMembershipService members;private final com.ayaantrix.collector.common.web.RequestTrace trace;
 WorkspaceTeamController(WorkspaceInvitationService invitations,WorkspaceMembershipService members,com.ayaantrix.collector.common.web.RequestTrace trace){this.invitations=invitations;this.members=members;this.trace=trace;}
 @GetMapping(value="/workspaces/{workspaceId}/members",params={"!page","!size","!eligiblePage"}) ResponseEntity<Team> list(@PathVariable UUID workspaceId){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(members.list(workspaceId));}
 @GetMapping(value="/workspaces/{workspaceId}/members",params={"page","!invitePage","!eligiblePage"})
 ResponseEntity<TeamPage> page(@PathVariable UUID workspaceId,@RequestParam int page,@RequestParam(defaultValue="25") int size){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(members.list(workspaceId,page,size));}
 @GetMapping(value="/workspaces/{workspaceId}/members",params={"page","invitePage","!eligiblePage"})
 ResponseEntity<TeamInvitationPage> pages(@PathVariable UUID workspaceId,@RequestParam int page,@RequestParam(defaultValue="25") int size,@RequestParam int invitePage,@RequestParam(defaultValue="25") int inviteSize){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(members.list(workspaceId,page,size,invitePage,inviteSize));}
 @GetMapping(value="/workspaces/{workspaceId}/members",params="eligiblePage")
 ResponseEntity<com.ayaantrix.collector.project.dto.ProjectDtos.Paged<Member>> eligible(@PathVariable UUID workspaceId,@RequestParam int eligiblePage,@RequestParam(defaultValue="25") int eligibleSize){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(members.eligibleMembers(workspaceId,eligiblePage,eligibleSize));}
 @PostMapping(value="/workspaces/{workspaceId}/members",consumes=MediaType.APPLICATION_JSON_VALUE)
 ResponseEntity<Map<String,Invitation>> invite(@PathVariable UUID workspaceId,@Valid @RequestBody Invite body,@RequestHeader("Idempotency-Key") String key,jakarta.servlet.http.HttpServletRequest request){return ResponseEntity.status(202).cacheControl(CacheControl.noStore()).body(Map.of("invitation",invitations.invite(workspaceId,body,key,trace.getTraceId(request))));}
 @PostMapping(value="/team-invitations/accept",consumes=MediaType.APPLICATION_JSON_VALUE)
 ResponseEntity<Map<String,SessionResponses.Membership>> accept(@Valid @RequestBody Accept body,@RequestHeader("Idempotency-Key") String key){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("membership",invitations.accept(body,key)));}
 @PostMapping(value="/team-invitations/recovery",consumes=MediaType.APPLICATION_JSON_VALUE)
 ResponseEntity<WorkspaceInvitationService.Recovery> requestRecovery(@Valid @RequestBody Accept body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(invitations.requestRecovery(body));}
 @GetMapping(value="/workspaces/{workspaceId}/team-invitation-recovery",params="!page")
 ResponseEntity<Map<String,List<WorkspaceInvitationService.Recovery>>> recovery(@PathVariable UUID workspaceId){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("data",invitations.recoveryRequests(workspaceId)));}
 @GetMapping(value="/workspaces/{workspaceId}/team-invitation-recovery",params="page")
 ResponseEntity<com.ayaantrix.collector.project.dto.ProjectDtos.Paged<WorkspaceInvitationService.Recovery>> recoveryPage(@PathVariable UUID workspaceId,@RequestParam int page,@RequestParam(defaultValue="25") int size){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(invitations.recoveryRequests(workspaceId,page,size));}
 @PostMapping("/workspaces/{workspaceId}/team-invitation-recovery/{id}/{decision}")
 ResponseEntity<WorkspaceInvitationService.Recovery> decide(@PathVariable UUID workspaceId,@PathVariable UUID id,@PathVariable String decision,jakarta.servlet.http.HttpServletRequest request){
  if(!Set.of("approve","reject").contains(decision))throw new com.ayaantrix.collector.common.error.ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Invalid decision.");
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(invitations.decideRecovery(workspaceId,id,decision.equals("approve"),trace.getTraceId(request)));
 }
 @PatchMapping(value="/workspaces/{workspaceId}/members/{memberId}",consumes=MediaType.APPLICATION_JSON_VALUE)
 ResponseEntity<Map<String,Member>> state(@PathVariable UUID workspaceId,@PathVariable UUID memberId,@Valid @RequestBody StateChange body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("member",members.state(workspaceId,memberId,body)));}
 @DeleteMapping("/workspaces/{workspaceId}/members/{memberId}") ResponseEntity<Void> remove(@PathVariable UUID workspaceId,@PathVariable UUID memberId){members.state(workspaceId,memberId,new StateChange(com.ayaantrix.collector.workspace.entity.WorkspaceMember.State.DISABLED,null));return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();}
 @DeleteMapping("/workspaces/{workspaceId}/member-invitations/{invitationId}") ResponseEntity<Void> revoke(@PathVariable UUID workspaceId,@PathVariable UUID invitationId){invitations.revoke(workspaceId,invitationId);return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();}
 @PostMapping(value="/workspaces/{workspaceId}/ownership-transfer",consumes=MediaType.APPLICATION_JSON_VALUE)
 ResponseEntity<Map<String,WorkspaceDtos.View>> transfer(@PathVariable UUID workspaceId,@Valid @RequestBody Transfer body,@RequestHeader("Idempotency-Key") String key){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("workspace",members.transfer(workspaceId,body,key)));}
}
