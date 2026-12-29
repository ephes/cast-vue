<template>
    <div class="comment-list" :key="targetIdentity">
        <p v-if="commentTree.error" class="cv-form-error" role="alert">{{ t('Comments could not be displayed.') }}</p>
        <ul v-if="rootComments.length > 0" class="cv-comment-list">
            <li v-for="comment in rootComments" :key="comment.id">
                <comment-item
                    @comment-submitted="submitComment"
                    :comment="comment"
                    :comments="comments"
                    :comments-enabled="commentMeta.commentsAreEnabled"
                />
            </li>
        </ul>
        <p v-else-if="!commentTree.error" class="cv-comments__notice">
            {{ commentMeta.commentsAreEnabled ? t('No comments yet. Start the conversation.') : t('No comments.') }}
        </p>
        <p class="cv-comments__held" role="status">{{ commentNotice }}</p>
        <comment-form v-if="commentMeta.commentsAreEnabled" @comment-submitted="submitComment"></comment-form>
    </div>
</template>

<script lang="ts">
import { defineComponent, PropType, ref, computed, watch, onBeforeUnmount, provide } from 'vue';
import CommentItem from './CommentItem.vue';
import { buildCommentTree, commentTreeKey } from '../helpers/commentTree';
import { commentErrors } from '../helpers/commentErrors';
import { t } from '../helpers/texts';
import CommentForm from './CommentForm.vue';
import { Comment, CommentMeta, CommentFormData, CommentInputData, CommentResponse, RefreshCommentSecurity } from './types';

// Django accepts a comment signature for two hours; renew it well before that.
const SECURITY_MAX_AGE_SECONDS = 60 * 60;

/** The comment target, with a new signature when the one from loading the post is old. */
const withFreshSecurity = async (target: CommentMeta, refresh: RefreshCommentSecurity): Promise<CommentMeta> => {
    try {
        const fresh = await refresh();
        // Only a signature for the same post may replace the one of this submission.
        if (fresh && fresh.content_type === target.content_type && String(fresh.object_pk) === String(target.object_pk)) {
            return { ...target, timestamp: fresh.timestamp, security_hash: fresh.security_hash };
        }
    } catch {
        // Send with the signature at hand; the server decides.
    }
    return target;
};

export default defineComponent({
    components: {
        CommentItem,
        CommentForm,
    },
    props: {
        comments: {
            type: Array as PropType<Comment[]>,
            required: true,
        },
        commentMeta: {
            type: Object as PropType<CommentMeta>,
            required: true,
        },
        refreshSecurity: {
            type: Function as PropType<RefreshCommentSecurity>,
            default: undefined,
        },
    },
    setup(props, context) {
        const commentError = ref("");
        const commentNotice = ref("");
        const targetIdentity = computed(() => JSON.stringify([
            props.commentMeta.content_type, props.commentMeta.object_pk,
            props.commentMeta.postCommentUrl.toString(),
        ]));
        let generation = 0;
        // Only the latest submission may set the notice; an earlier response arriving late must not.
        let latestSubmission = 0;
        watch(targetIdentity, () => { generation += 1; commentError.value = ''; commentNotice.value = ''; }, { flush: 'sync' });
        onBeforeUnmount(() => { generation += 1; });
        const commentTree = computed(() => buildCommentTree(props.comments));
        provide(commentTreeKey, commentTree);
        const rootComments = computed(() => commentTree.value.children.get(null) ?? []);

        const submitComment = (comment: CommentInputData, complete: (message?: string) => void = () => {}) => {
            const owner = generation;
            const target = { ...props.commentMeta };
            const submission = ++latestSubmission;
            commentNotice.value = "";
            let destination: URL;
            try {
                destination = new URL(target.postCommentUrl.toString(), window.location.href);
                if (!['http:', 'https:'].includes(destination.protocol) ||
                    destination.origin !== window.location.origin || destination.username || destination.password) {
                    throw new Error('Invalid comment destination');
                }
            } catch {
                commentError.value = t("Could not save your comment. Please retry.");
                complete(commentError.value);
                return;
            }
            const send = (security: CommentMeta) => {
                const newComment: CommentFormData = {
                    content_type: target.content_type,
                    object_pk: target.object_pk,
                    comment: comment.comment,
                    name: comment.name,
                    email: comment.email,
                    title: comment.title,
                    security_hash: security.security_hash,
                    timestamp: security.timestamp,
                    parent: comment.parent ?? "",
                }
                const newCommentData = new URLSearchParams();
                Object.keys(newComment).forEach(key => newCommentData.append(key, newComment[key]));

                return fetch(destination, {
                    redirect: "error",
                    credentials: "same-origin",
                    method: "POST",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                        "X-CSRFToken": target.csrfToken,
                        "X-Requested-With": "XMLHttpRequest",
                    },
                    body: newCommentData
                });
            };

            const age = Date.now() / 1000 - Number(target.timestamp);
            const isOld = !Number.isFinite(age) || age > SECURITY_MAX_AGE_SECONDS;
            const response = isOld && props.refreshSecurity
                ? withFreshSecurity(target, props.refreshSecurity).then(send)
                : send(target);
            response
            .then(response => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json() as Promise<CommentResponse>
            })
            .then(json => {
                if (owner !== generation) return;
                if (json.success) {
                    // cache invalidate post detail + refetch
                    commentError.value = "";
                    // A held comment is saved but not shown until a moderator approves it.
                    if (submission === latestSubmission) {
                        if (json.awaiting_approval) commentNotice.value = t("Thank you. Your comment appears once it has been approved.");
                        // Staff-only `is_moderated` is also true for a comment the spam filter removed, so it promises no approval.
                        else if (json.is_moderated) commentNotice.value = t("Your comment was saved but is not public.");
                    }
                    complete();
                    if (owner === generation) context.emit("comment-posted", { content_type: target.content_type, object_pk: target.object_pk });
                } else {
                    // comment not successfully saved
                    const errorMessage = commentErrors(json.errors);
                    if (json.is_moderated) {
                        commentError.value = t("Your comment was moderated: %(errors)s", { errors: errorMessage })
                    } else {
                        commentError.value = t("Some other error occurred saving comment: %(errors)s", { errors: errorMessage })
                    }
                    complete(commentError.value);
                }
                return json
            })
            .catch(() => {
                if (owner !== generation) return;
                commentError.value = t("Could not save your comment. Please retry.");
                complete(commentError.value);
            });
        };

        return {
            targetIdentity,
            commentError,
            commentNotice,
            submitComment,
            rootComments,
            commentTree,
            t,
        }
    }
});
</script>
