import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ApiError,
  apiService,
  type DomainRecommendationsResponse,
} from '../../services/api';

interface DomainRecommendationsPanelProps {
  data: DomainRecommendationsResponse | null;
  loading?: boolean;
  onSelectDomain: (domain: string) => void;
  onUpdated?: () => void;
  onFilterDomainInExplore?: (domain: string) => void;
  onNotify?: (msg: string) => void;
}

/**
 * Shared domain-aware recommendations panel for AI Skill Matching and Explore Students.
 */
export const DomainRecommendationsPanel: React.FC<DomainRecommendationsPanelProps> = ({
  data,
  loading = false,
  onSelectDomain,
  onUpdated,
  onFilterDomainInExplore,
  onNotify,
}) => {
  const [addingSkillId, setAddingSkillId] = useState<string | null>(null);
  const [addedSkillIds, setAddedSkillIds] = useState<Set<string>>(new Set());
  const [connectingPeerId, setConnectingPeerId] = useState<string | null>(null);
  const [requestedPeerIds, setRequestedPeerIds] = useState<Set<string>>(new Set());

  if (!loading && !data) return null;

  const handleAddGoal = async (skillId: string, skillName: string) => {
    if (addingSkillId) return;
    setAddingSkillId(skillId);
    try {
      await apiService.profile.addLearningGoal({
        skillId,
        targetLevel: 'INTERMEDIATE',
      });
      setAddedSkillIds((prev) => new Set(prev).add(skillId));
      onNotify?.(`Added "${skillName}" to your learning goals.`);
      onUpdated?.();
    } catch (err) {
      onNotify?.(err instanceof ApiError ? err.message : 'Could not add learning goal.');
    } finally {
      setAddingSkillId(null);
    }
  };

  const handleConnect = async (peerId: string, peerName: string) => {
    if (connectingPeerId) return;
    setConnectingPeerId(peerId);
    try {
      await apiService.connections.request({ receiverId: peerId });
      setRequestedPeerIds((prev) => new Set(prev).add(peerId));
      onNotify?.(`Connection request sent to ${peerName}.`);
      onUpdated?.();
    } catch (err) {
      onNotify?.(err instanceof ApiError ? err.message : 'Could not send connection request.');
    } finally {
      setConnectingPeerId(null);
    }
  };

  const detectedLabel =
    data && data.detectedDomains.length > 0
      ? `Based on your profile: ${data.detectedDomains.join(', ')}`
      : 'Select a domain track to view recommended skills and peers';

  return (
    <section
      aria-label="Domain-Based Recommendations"
      className="bg-surface-container border border-cyan/40 rounded-xl p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="material-symbols-outlined text-cyan text-[20px]">explore</span>
            <h2 className="font-headline text-title-lg text-on-surface">
              Domain Recommendations{data?.activeDomain ? ` · ${data.activeDomain}` : ''}
            </h2>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            {detectedLabel}
          </p>
        </div>

        {onFilterDomainInExplore && data?.activeDomain && (
          <button
            type="button"
            onClick={() => onFilterDomainInExplore(data.activeDomain)}
            className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant hover:border-cyan font-label text-label-sm text-cyan"
          >
            Filter Explore by {data.activeDomain}
          </button>
        )}
      </div>

      {data && data.availableDomains.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.availableDomains.map((dom) => {
            const isActive = dom === data.activeDomain;
            const isDetected = data.detectedDomains.includes(dom);
            return (
              <button
                key={dom}
                type="button"
                onClick={() => onSelectDomain(dom)}
                className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary border-primary'
                    : isDetected
                      ? 'bg-secondary-container/70 border-cyan/50 text-on-secondary-container hover:border-cyan'
                      : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {dom}
                {isDetected ? ' ★' : ''}
              </button>
            );
          })}
        </div>
      )}

      {loading && !data ? (
        <div className="p-4 rounded-lg bg-surface border border-outline-variant text-body-sm text-on-surface-variant">
          Loading domain recommendations...
        </div>
      ) : (
        data && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Recommended Skills for Active Domain */}
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-title-md text-on-surface">
                  Recommended Skills in {data.activeDomain} ({data.recommendedSkills.length})
                </h3>
                <Link
                  to="/student/profile"
                  className="font-label text-label-sm text-cyan hover:underline"
                >
                  Edit Skills
                </Link>
              </div>
              {data.recommendedSkills.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  You already cover the core skills in {data.activeDomain}. Try another domain chip above to expand.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {data.recommendedSkills.map((sk) => {
                    const isAdded = sk.alreadyLearning || addedSkillIds.has(sk.skillId);
                    return (
                      <div
                        key={sk.skillId}
                        className="p-3 rounded-lg bg-surface border border-outline-variant flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-headline text-label-md text-on-surface">
                              {sk.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-[10px]">
                              {sk.category}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                            {sk.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isAdded || addingSkillId === sk.skillId}
                          onClick={() => handleAddGoal(sk.skillId, sk.name)}
                          className={`shrink-0 px-2.5 py-1.5 rounded font-label text-label-sm border transition-colors ${
                            isAdded
                              ? 'bg-secondary-container border-cyan/50 text-on-secondary-container'
                              : 'bg-primary text-on-primary border-primary hover:bg-electric-violet disabled:opacity-50'
                          }`}
                        >
                          {isAdded
                            ? 'In Goals'
                            : addingSkillId === sk.skillId
                              ? 'Adding...'
                              : '+ Add Goal'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recommended Peers & Mentors for Active Domain */}
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-title-md text-on-surface">
                  Domain Peers &amp; Mentors ({data.recommendedPeers.length})
                </h3>
                <Link
                  to="/mentorship"
                  className="font-label text-label-sm text-cyan hover:underline"
                >
                  Open Mentorship
                </Link>
              </div>
              {data.recommendedPeers.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No discoverable peers matched {data.activeDomain} yet. Try switching domain chips above.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {data.recommendedPeers.map((peer) => {
                    const isRequested =
                      peer.interactionStatus === 'REQUESTED' ||
                      requestedPeerIds.has(peer.userId);
                    return (
                      <div
                        key={peer.userId}
                        className="p-3 rounded-lg bg-surface border border-outline-variant flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-headline text-label-md text-on-surface">
                              {peer.name}
                            </span>
                            <span className="font-mono text-[11px] text-cyan">
                              {peer.domainScore}/100 Fit
                            </span>
                            {peer.openToMentoring && (
                              <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-mono text-[10px]">
                                Mentor
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                            {peer.reason}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Link
                            to={`/users/${peer.userId}/profile`}
                            className="px-2.5 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm"
                          >
                            View
                          </Link>
                          <button
                            type="button"
                            disabled={isRequested || connectingPeerId === peer.userId}
                            onClick={() => handleConnect(peer.userId, peer.name)}
                            className="px-2.5 py-1.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-sm disabled:opacity-50"
                          >
                            {isRequested
                              ? 'Requested'
                              : connectingPeerId === peer.userId
                                ? '...'
                                : 'Connect'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </section>
  );
};
