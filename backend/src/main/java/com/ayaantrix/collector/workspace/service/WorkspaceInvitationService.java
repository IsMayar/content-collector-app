package com.ayaantrix.collector.workspace.service;
import com.ayaantrix.collector.auth.entity.*;
import com.ayaantrix.collector.auth.repository.*;
import com.ayaantrix.collector.auth.security.*;
import com.ayaantrix.collector.auth.delivery.VerificationOutbox;
import com.ayaantrix.collector.auth.dto.SessionResponses;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.common.repository.*;
import com.ayaantrix.collector.workspace.dto.WorkspaceTeamDtos.*;
import com.ayaantrix.collector.workspace.entity.*;
import com.ayaantrix.collector.workspace.repository.*;
import com.ayaantrix.collector.workspace.security.WorkspaceAuthorization;
import com.ayaantrix.collector.project.repository.ProjectAssignmentRepository;
import jakarta.validation.Validator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.json.JsonMapper;
import java.time.*;
import java.util.*;
@Service @Transactional
public class WorkspaceInvitationService {
 private final WorkspaceAuthorization auth;private final WorkspaceRepository workspaces;private final WorkspaceMemberRepository members;
 private final WorkspaceInvitationRepository invitations;private final AccountTokenRepository tokens;private final UserAccountRepository users;
 private final SecureAccountTokens secrets;private final VerificationOutbox outbox;private final WorkspaceTeamPolicy policy;
 private final IdempotencyRepository requests;private final AuditRepository audit;private final ProjectAssignmentRepository assignments;
 @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;
 private final Clock clock;private final Validator validator;private final JsonMapper json;
 @org.springframework.beans.factory.annotation.Autowired private com.ayaantrix.collector.common.security.WorkspaceAbusePolicy abuse;
 WorkspaceInvitationService(WorkspaceAuthorization auth,WorkspaceRepository workspaces,WorkspaceMemberRepository members,WorkspaceInvitationRepository invitations,
 AccountTokenRepository tokens,UserAccountRepository users,SecureAccountTokens secrets,VerificationOutbox outbox,WorkspaceTeamPolicy policy,IdempotencyRepository requests,
 AuditRepository audit,ProjectAssignmentRepository assignments,Clock clock,Validator validator,JsonMapper json){this.auth=auth;this.workspaces=workspaces;this.members=members;this.invitations=invitations;this.tokens=tokens;this.users=users;this.secrets=secrets;this.outbox=outbox;this.policy=policy;this.requests=requests;this.audit=audit;this.assignments=assignments;this.clock=clock;this.validator=validator;this.json=json;}
 public Invitation invite(UUID workspace,Invite input,String key,String trace){
  var access=auth.require(workspace,auth.actor(),true);valid(input);policy.writable(access.workspace());String email=EmailAddresses.normalize(input.email());
  var now=clock.instant();String route="/api/v1/workspaces/"+workspace+"/members",hash=IdempotencyRepository.hash(email);
  var replay=requests.replay(workspace,access.member().userId(),route,key,hash,now);if(replay.isPresent())return json.readValue(replay.get(),Invitation.class);
  invitations.expire(workspace,now);
  if(users.findByEmailNormalized(email).flatMap(u->members.findByWorkspaceIdAndUserId(workspace,u.getId())).filter(m->m.state()==WorkspaceMember.State.ACTIVE).isPresent())throw conflict("MEMBER_EXISTS","This workspace already has that member.");
  if(invitations.existsByWorkspaceIdAndEmailAndState(workspace,email,"PENDING"))throw conflict("INVITATION_PENDING","An invitation is already pending for this email. Revoke it before issuing a replacement.");
  policy.capacity(access.workspace(),1);abuse.invitation(workspace,email);String raw=secrets.generate();var token=tokens.saveAndFlush(new AccountToken(workspace,email,secrets.digest(raw),now));
  var invitation=invitations.saveAndFlush(new WorkspaceInvitation(token.getId(),workspace,email,access.member().userId(),now));
  outbox.enqueue(token,raw,trace);audit.write(workspace,null,access.member().userId(),"TEAM_INVITATION_CREATED","INVITATION",invitation.id(),Map.of(),now);
  var result=summary(invitation,token,now);requests.remember(workspace,access.member().userId(),route,key,hash,json.writeValueAsString(result),202,now);return result;
 }
 public SessionResponses.Membership accept(Accept input,String key){
  UUID actor=auth.actor();valid(input);String digest;try{digest=secrets.digest(input.token());}catch(IllegalArgumentException e){throw invalidToken();}
  var candidate=tokens.findByTokenHashAndPurpose(digest,TokenPurpose.TEAM_INVITE).orElseThrow(WorkspaceInvitationService::invalidToken);
  var workspace=workspaces.lockInvitationWorkspace(candidate.getWorkspaceId()).orElseThrow(WorkspaceInvitationService::invalidToken);
  var invitation=invitations.findByWorkspaceIdAndId(workspace.id(),candidate.getId()).orElseThrow(WorkspaceInvitationService::invalidToken);
  var user=users.findById(actor).orElseThrow(WorkspaceInvitationService::invalidToken);
  if(!candidate.getEmailNormalized().equals(user.getEmailNormalized()))throw new ApiException(HttpStatus.FORBIDDEN,"INVITATION_EMAIL_MISMATCH","Sign in with the verified account invited to this workspace.");
  var now=clock.instant();String route="/api/v1/workspaces/"+workspace.id()+"/team-invitations/accept",hash=IdempotencyRepository.hash(digest);
  var replay=requests.replay(workspace.id(),actor,route,key,hash,now);
  if(replay.isPresent()){
   var current=members.findByWorkspaceIdAndUserId(workspace.id(),actor).filter(m->m.state()==WorkspaceMember.State.ACTIVE).orElseThrow(WorkspaceInvitationService::invalidToken);
   if(!actor.equals(invitation.acceptedBy()))throw invalidToken();return membership(workspace,current);
  }
  if(candidate.getRevokedAt()!=null || invitation.state().equals("REVOKED"))throw new ApiException(HttpStatus.GONE,"TOKEN_REVOKED","This team invitation was revoked.");
  if(candidate.getConsumedAt()!=null)throw new ApiException(HttpStatus.GONE,"TOKEN_CONSUMED","This team invitation was already accepted.");
  if(!candidate.isUsableFor(TokenPurpose.TEAM_INVITE,now))throw new ApiException(HttpStatus.GONE,"TOKEN_EXPIRED","This team invitation has expired.");
  if(!policy.canDeliver(candidate))throw invalidToken();policy.capacity(workspace,0);
  var existing=members.findByWorkspaceIdAndUserId(workspace.id(),actor);
  if(existing.filter(m->m.state()==WorkspaceMember.State.ACTIVE).isPresent())throw conflict("MEMBER_EXISTS","This workspace already has that member.");
  if(tokens.consume(candidate.getId(),TokenPurpose.TEAM_INVITE,now)!=1)throw invalidToken();
  var member=members.findByWorkspaceIdAndUserId(workspace.id(),actor).orElseGet(()->new WorkspaceMember(workspace.id(),actor,WorkspaceRole.MEMBER,now));
  assignments.revokeMembership(workspace.id(),member.id());member.state(WorkspaceMember.State.ACTIVE,now);member=members.saveAndFlush(member);
  invitation=invitations.findByWorkspaceIdAndId(workspace.id(),candidate.getId()).orElseThrow(WorkspaceInvitationService::invalidToken);invitation.consume(actor,now);invitations.saveAndFlush(invitation);
  outbox.discardTeamInvitationJob(candidate.getId(),now);audit.write(workspace.id(),null,actor,"TEAM_INVITATION_ACCEPTED","MEMBER",member.id(),Map.of(),now);
  var result=membership(workspace,member);requests.remember(workspace.id(),actor,route,key,hash,json.writeValueAsString(result),200,now);return result;
 }
 public record Recovery(UUID id,UUID workspaceId,String email,String state,Instant requestedAt){}
 private List<Recovery> recoveryRows(String where,Object... args){
  return jdbc.query("select id,workspace_id,email_normalized,state,requested_at from collector.team_invitation_recovery where "+where,
   (rs,n)->new Recovery(rs.getObject("id",UUID.class),rs.getObject("workspace_id",UUID.class),rs.getString("email_normalized"),rs.getString("state"),rs.getTimestamp("requested_at").toInstant()),args);
 }
 public Recovery requestRecovery(Accept input){
  UUID actor=auth.actor();valid(input);String digest;try{digest=secrets.digest(input.token());}catch(IllegalArgumentException e){throw invalidToken();}
  var token=tokens.findByTokenHashAndPurpose(digest,TokenPurpose.TEAM_INVITE).orElseThrow(WorkspaceInvitationService::invalidToken);
  var workspace=workspaces.lockInvitationWorkspace(token.getWorkspaceId()).orElseThrow(WorkspaceInvitationService::invalidToken);
  var invitation=invitations.findByWorkspaceIdAndId(workspace.id(),token.getId()).orElseThrow(WorkspaceInvitationService::invalidToken);
  var user=users.findById(actor).orElseThrow(WorkspaceInvitationService::invalidToken);
  if(user.getState()!=AccountState.ACTIVE || user.getVerifiedAt()==null || !invitation.email().equals(user.getEmailNormalized()))throw new ApiException(HttpStatus.FORBIDDEN,"INVITATION_EMAIL_MISMATCH","Sign in with the verified account invited to this workspace.");
  var now=clock.instant();
  if(members.findByWorkspaceIdAndUserId(workspace.id(),actor).filter(m->m.state()==WorkspaceMember.State.ACTIVE).isPresent()){
   auth.require(workspace.id(),actor,false);
   return new Recovery(null,workspace.id(),invitation.email(),"ACTIVE",now);
  }
  var previous=recoveryRows("source_invitation_id=?",invitation.id());
  if(!previous.isEmpty())return previous.getFirst();
  if(token.isUsableFor(TokenPurpose.TEAM_INVITE,now) && invitation.state().equals("PENDING"))throw conflict("INVITATION_USABLE","Your invitation is still valid. Accept it instead.");
  if(workspace.state()!=Workspace.State.ACTIVE)throw conflict("WORKSPACE_UNAVAILABLE","This workspace is unavailable.");
  var pending=recoveryRows("workspace_id=? and email_normalized=? and state='PENDING'",workspace.id(),invitation.email());
  if(!pending.isEmpty())return pending.getFirst();
  UUID id=UUID.randomUUID();
  jdbc.update("insert into collector.team_invitation_recovery(id,workspace_id,source_invitation_id,requester_id,email_normalized,state,requested_at) values (?,?,?,?,?,'PENDING',?)",id,workspace.id(),invitation.id(),actor,invitation.email(),java.sql.Timestamp.from(now));
  audit.write(workspace.id(),null,actor,"TEAM_INVITATION_RECOVERY_REQUESTED","INVITATION",invitation.id(),Map.of("requestId",id.toString()),now);
  return recoveryRows("id=?",id).getFirst();
 }
 public List<Recovery> recoveryRequests(UUID workspace){
  auth.require(workspace,auth.actor(),true);
  return recoveryRows("workspace_id=? and state='PENDING' order by requested_at desc",workspace);
 }
 public com.ayaantrix.collector.project.dto.ProjectDtos.Paged<Recovery> recoveryRequests(UUID workspace,int page,int size){
  auth.require(workspace,auth.actor(),true);
  if(page<0||size<1||size>100||(long)page*size>Integer.MAX_VALUE)
   throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Recovery request page is invalid.");
  var data=recoveryRows("workspace_id=? and state='PENDING' order by requested_at desc,id desc limit ? offset ?",workspace,size,(long)page*size);
  long total=jdbc.queryForObject("select count(*) from collector.team_invitation_recovery where workspace_id=? and state='PENDING'",Long.class,workspace);
  return new com.ayaantrix.collector.project.dto.ProjectDtos.Paged<>(data,new com.ayaantrix.collector.project.dto.ProjectDtos.Page(page,size,total));
 }
 public Recovery decideRecovery(UUID workspace,UUID id,boolean approve,String trace){
  var access=auth.require(workspace,auth.actor(),true);
  var row=recoveryRows("workspace_id=? and id=?",workspace,id).stream().findFirst().orElseThrow(WorkspaceInvitationService::missing);
  if(!row.state().equals("PENDING"))return row;
  var now=clock.instant();String state=approve?"APPROVED":"REJECTED";
  if(approve){
   policy.writable(access.workspace());
   if(users.findByEmailNormalized(row.email()).flatMap(u->members.findByWorkspaceIdAndUserId(workspace,u.getId())).filter(m->m.state()==WorkspaceMember.State.ACTIVE).isEmpty()){
    cancelForEmail(workspace,row.email(),access.member().userId());
    invite(workspace,new Invite(row.email(),"MEMBER"),id.toString(),trace);
   }
  }
  jdbc.update("update collector.team_invitation_recovery set state=?,decided_at=?,decided_by=? where id=? and workspace_id=?",state,java.sql.Timestamp.from(now),access.member().userId(),id,workspace);
  audit.write(workspace,null,access.member().userId(),"TEAM_INVITATION_RECOVERY_"+state,"INVITATION",id,Map.of(),now);
  return recoveryRows("id=?",id).getFirst();
 }
 public void revoke(UUID workspace,UUID id){var access=auth.require(workspace,auth.actor(),true);revoke(workspace,id,access.member().userId());}
 void revoke(UUID workspace,UUID id,UUID actor){var invite=invitations.findByWorkspaceIdAndId(workspace,id).orElseThrow(WorkspaceInvitationService::missing);
  if(invite.state().equals("CONSUMED"))throw conflict("INVITATION_CONSUMED","The invitation has already been accepted. Manage the member instead.");
  if(invite.state().equals("REVOKED"))return;var now=clock.instant();tokens.revoke(invite.id(),TokenPurpose.TEAM_INVITE,now);
  invite=invitations.findByWorkspaceIdAndId(workspace,id).orElseThrow(WorkspaceInvitationService::missing);invite.revoke(now);invitations.saveAndFlush(invite);outbox.discardTeamInvitationJob(id,now);audit.write(workspace,null,actor,"TEAM_INVITATION_REVOKED","INVITATION",id,Map.of(),now);
 }
 void cancelForEmail(UUID workspace,String email,UUID actor){for(var invite:invitations.findByWorkspaceIdAndStateAndEmailOrderByCreatedAtDescIdDesc(workspace,"PENDING",email))revoke(workspace,invite.id(),actor);}
 void cancelPending(UUID workspace,UUID actor){for(var invite:invitations.findByWorkspaceIdAndStateOrderByCreatedAtDescIdDesc(workspace,"PENDING"))revoke(workspace,invite.id(),actor);}
 private static final String PENDING_FILTER=" from collector.workspace_invitations i join collector.access_tokens t on t.id=i.id and t.workspace_id=i.workspace_id where i.workspace_id=? and i.state='PENDING' and t.expires_at>? and t.consumed_at is null and t.revoked_at is null";
 com.ayaantrix.collector.project.dto.ProjectDtos.Paged<Invitation> pendingPage(UUID workspace,int page,int size){
  if(page<0 || size<1 || size>100 || (long)page*size>Integer.MAX_VALUE)
   throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Invitation page is invalid.");
  var now=java.sql.Timestamp.from(clock.instant());
  var data=jdbc.query("select i.id,i.email_normalized,t.expires_at"+PENDING_FILTER+" order by i.created_at desc,i.id desc limit ? offset ?",
      (row,n)->new Invitation(row.getObject("id",UUID.class),row.getString("email_normalized"),row.getTimestamp("expires_at").toInstant(),"PENDING"),
      workspace,now,size,(long)page*size);
  long total=jdbc.queryForObject("select count(*)"+PENDING_FILTER,Long.class,workspace,now);
  return new com.ayaantrix.collector.project.dto.ProjectDtos.Paged<>(data,new com.ayaantrix.collector.project.dto.ProjectDtos.Page(page,size,total));
 }
 List<Invitation> summaries(UUID workspace){
  var now=clock.instant();
  var all=invitations.findByWorkspaceIdOrderByCreatedAtDescIdDesc(workspace).stream()
      .map(i->summary(i,tokens.findById(i.id()).orElseThrow(WorkspaceInvitationService::invalidToken),now)).toList();
  // Capacity counts every usable pending invitation, not merely the latest 100.
  // Always include every pending invitation so owners can find and revoke it;
  // cap only historical records to prevent an unbounded historical response.
  return visibleSummaries(all,now);
 }
 static List<Invitation> visibleSummaries(List<Invitation> newestFirst,Instant now){
  var visible=new ArrayList<Invitation>();
  int historical=0;
  for(var invite:newestFirst){
   if("PENDING".equals(invite.state()) && invite.expiresAt().isAfter(now))visible.add(invite);
   else if(historical++<100)visible.add(invite);
  }
  return visible;
 }
 private static Invitation summary(WorkspaceInvitation i,AccountToken t,Instant now){
  String state=i.state();
  if(state.equals("PENDING")){
   if(t.getRevokedAt()!=null)state="REVOKED";
   else if(t.getConsumedAt()!=null)state="CONSUMED";
   else if(!now.isBefore(t.getExpiresAt()))state="EXPIRED";
  }
  return new Invitation(i.id(),i.email(),t.getExpiresAt(),state);
 }
 private static SessionResponses.Membership membership(Workspace w,WorkspaceMember m){return new SessionResponses.Membership(m.id(),w.id(),w.name(),m.role().name());}
 private void valid(Object input){if(input==null || !validator.validate(input).isEmpty())throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Team request fields are invalid.");}
 static ApiException missing(){return new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","The requested resource is unavailable.");}
 static ApiException invalidToken(){return new ApiException(HttpStatus.BAD_REQUEST,"TOKEN_INVALID","This team invitation is unavailable.");}
 static ApiException conflict(String code,String detail){return new ApiException(HttpStatus.CONFLICT,code,detail);}
}
