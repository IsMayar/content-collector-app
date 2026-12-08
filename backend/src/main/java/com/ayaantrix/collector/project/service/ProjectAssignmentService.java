package com.ayaantrix.collector.project.service;
import com.ayaantrix.collector.project.dto.ProjectAssignmentDtos.*;
import com.ayaantrix.collector.project.entity.ProjectAssignment;
import com.ayaantrix.collector.project.repository.*;
import com.ayaantrix.collector.project.security.ProjectAuthorization;
import com.ayaantrix.collector.workspace.repository.WorkspaceMemberRepository;
import com.ayaantrix.collector.workspace.entity.*;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.common.repository.AuditRepository;
import jakarta.validation.Validator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.util.*;
@Service @Transactional
public class ProjectAssignmentService {
 private final ProjectAuthorization auth;private final ProjectRepository projects;private final ProjectAssignmentRepository assignments;
 private final WorkspaceMemberRepository members;private final AuditRepository audit;private final Clock clock;private final Validator validator;
 ProjectAssignmentService(ProjectAuthorization auth,ProjectRepository projects,ProjectAssignmentRepository assignments,WorkspaceMemberRepository members,AuditRepository audit,Clock clock,Validator validator){this.auth=auth;this.projects=projects;this.assignments=assignments;this.members=members;this.audit=audit;this.clock=clock;this.validator=validator;}
 @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;
 public CandidatePage candidates(UUID workspace,UUID project,int page,int size,boolean includeAvailable,String search){
  auth.access(workspace,true);
  var p=projects.findByWorkspaceIdAndId(workspace,project).orElseThrow(ProjectAuthorization::missing);
  if(p.state()==com.ayaantrix.collector.project.entity.ProjectState.DELETION_PENDING)throw ProjectAuthorization.missing();
  if(page<0||size<1||size>100||(long)page*size>Integer.MAX_VALUE||search==null||search.length()>254)
   throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Member selection page is invalid.");
  String scope=" from collector.workspace_members m join collector.users u on u.id=m.user_id"
   +" left join collector.project_members a on a.workspace_id=m.workspace_id and a.project_id=? and a.workspace_member_id=m.id"
   +" where m.workspace_id=? and m.state='ACTIVE' and m.role='MEMBER' and u.state='ACTIVE' and u.verified_at is not null";
  String filter=" and (? or a.id is not null) and strpos(lower(u.display_name || ' ' || u.email_normalized),lower(?))>0";
  long eligible=jdbc.queryForObject("select count(*)"+scope,Long.class,project,workspace);
  long assigned=jdbc.queryForObject("select count(*)"+scope+" and a.id is not null",Long.class,project,workspace);
  long total=jdbc.queryForObject("select count(*)"+scope+filter,Long.class,project,workspace,includeAvailable,search.strip());
  var data=jdbc.query("select m.id member_id,u.id user_id,u.email_normalized,u.display_name,a.id assignment_id,a.can_review,a.can_export"+scope+filter+
      " order by m.created_at,m.id limit ? offset ?",(row,n)->{
    UUID member=row.getObject("member_id",UUID.class);
    var user=new com.ayaantrix.collector.auth.dto.SessionResponses.User(row.getObject("user_id",UUID.class),row.getString("email_normalized"),row.getString("display_name"),true);
    var view=new com.ayaantrix.collector.workspace.dto.WorkspaceTeamDtos.Member(member,user,WorkspaceRole.MEMBER,WorkspaceMember.State.ACTIVE);
    var assignment=row.getObject("assignment_id")==null?null:new Assignment(member,row.getBoolean("can_review"),row.getBoolean("can_export"));
    return new Candidate(view,assignment);
  },project,workspace,includeAvailable,search.strip(),size,(long)page*size);
  return new CandidatePage(data,new com.ayaantrix.collector.project.dto.ProjectDtos.Page(page,size,total),eligible,assigned);
 }
 public List<Assignment> list(UUID workspace,UUID project){auth.access(workspace,true);var p=projects.findByWorkspaceIdAndId(workspace,project).orElseThrow(ProjectAuthorization::missing);if(p.state()==com.ayaantrix.collector.project.entity.ProjectState.DELETION_PENDING)throw ProjectAuthorization.missing();return assignments.findByWorkspaceIdAndProjectId(workspace,project).stream().map(ProjectAssignmentService::view).toList();}
 public Assignment put(UUID workspace,UUID project,UUID member,Change input){
  var access=auth.access(workspace,true);auth.writable(access);if(input==null||!validator.validate(input).isEmpty())throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Assignment fields are invalid.");
  var p=projects.lockForStructure(workspace,project).orElseThrow(ProjectAuthorization::missing);if(!p.structureEditable())throw new ApiException(HttpStatus.CONFLICT,"READ_ONLY","This project cannot change assignments in its current state.");
  auth.entitlements().require(auth.entitlements().admissionPlan(workspace).teamAssignments(),"project assignments");
  members.eligibleAssignee(workspace,member).orElseThrow(ProjectAuthorization::missing);
  var before=assignments.findByWorkspaceIdAndProjectIdAndWorkspaceMemberId(workspace,project,member);
  if(before.filter(a->a.canReview()==input.canReview()&&a.canExport()==input.canExport()).isPresent())return view(before.get());
  var a=before.orElseGet(()->new ProjectAssignment(workspace,project,member,input.canReview(),input.canExport(),clock.instant()));a.update(input.canReview(),input.canExport(),clock.instant());assignments.saveAndFlush(a);
  audit.write(workspace,project,access.member().userId(),"PROJECT_ASSIGNMENT_CHANGED","MEMBER",member,Map.of("canReview",input.canReview(),"canExport",input.canExport()),clock.instant());return view(a);
 }
 public void revoke(UUID workspace,UUID project,UUID member){var access=auth.access(workspace,true);var p=projects.lockForStructure(workspace,project).orElseThrow(ProjectAuthorization::missing);if(p.state()==com.ayaantrix.collector.project.entity.ProjectState.DELETION_PENDING)throw ProjectAuthorization.missing();members.findByWorkspaceIdAndId(workspace,member).orElseThrow(ProjectAuthorization::missing);if(assignments.revoke(workspace,project,member)>0)audit.write(workspace,project,access.member().userId(),"PROJECT_ASSIGNMENT_REVOKED","MEMBER",member,Map.of(),clock.instant());}
 private static Assignment view(ProjectAssignment a){return new Assignment(a.memberId(),a.canReview(),a.canExport());}
}
