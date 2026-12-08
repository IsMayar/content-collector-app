package com.ayaantrix.collector.project.dto;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import java.util.List;
import com.ayaantrix.collector.workspace.dto.WorkspaceTeamDtos.Member;
public final class ProjectAssignmentDtos {
 private ProjectAssignmentDtos(){}
 public record Change(@NotNull Boolean canReview,@NotNull Boolean canExport){}
 public record Assignment(UUID memberId,boolean canReview,boolean canExport){}
 public record Candidate(Member member,Assignment assignment){}
 public record CandidatePage(List<Candidate> data,ProjectDtos.Page page,long eligibleCount,long assignedCount){}
}
