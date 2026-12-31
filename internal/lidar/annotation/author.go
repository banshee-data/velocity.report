package annotation

import (
	"fmt"
	"regexp"
	"strings"
)

const authorPart = "[A-Za-z0-9][A-Za-z0-9._+-]*"

var agentAuthor = regexp.MustCompile("^agent:(" + authorPart + ")/(" + authorPart + ")@(" + authorPart + ")$")

// IsAgentAuthor recognises the reserved namespace, including invalid attempts.
// ValidateAuthor checks the exact spelling before storage or publication.
func IsAgentAuthor(author string) bool {
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(author)), "agent:")
}

// ValidateAuthor leaves existing operator identities alone. Syntax cannot
// authenticate an author or determine which model a caller actually ran.
func ValidateAuthor(author string) error {
	if !IsAgentAuthor(author) {
		return nil
	}
	parts := agentAuthor.FindStringSubmatch(author)
	if parts == nil {
		return fmt.Errorf("expected agent:<provider>/<model>@<version>, got %q", author)
	}
	for _, s := range parts[1:] {
		switch strings.ToLower(s) {
		case "unknown", "latest", "unspecified", "tbd", "placeholder":
			return fmt.Errorf("agent author requires a specific model and version, got %q", author)
		}
	}
	return nil
}

// ValidateLabelAuthor checks membership records. Physical records have a
// separate reviewer and keep their original provenance after human review.
func ValidateLabelAuthor(p Provenance, status ReviewStatus) error {
	if err := ValidateAuthor(p.Author); err != nil {
		return err
	}
	if status == StatusReviewed && IsAgentAuthor(p.Author) {
		return fmt.Errorf("agent membership proposals require human review")
	}
	return nil
}
