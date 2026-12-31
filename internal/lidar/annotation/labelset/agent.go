package labelset

import (
	"reflect"

	"github.com/banshee-data/velocity.report/internal/lidar/annotation"
)

// The local journal isn't published. Attribute changed records on the cloned
// head before diffing, including membership-only changes. A pose has its own
// author and editing it alone must not take credit for the underlying mask.
func (s *State) attributeAgent(base *State, author string) {
	objects := map[string]annotation.Object{}
	for _, o := range base.Records.Objects {
		objects[o.ObjectID] = o
	}
	for i := range s.Records.Objects {
		o := &s.Records.Objects[i]
		if objects[o.ObjectID] != *o {
			o.Provenance.Author = author
		}
	}
	masks := map[maskKey]Mask{}
	for _, m := range base.Masks {
		masks[maskKey{m.ObjectID, m.WindowID}] = m
	}
	for i := range s.Masks {
		m := &s.Masks[i]
		old := masks[maskKey{m.ObjectID, m.WindowID}]
		if m.Pose != nil && !reflect.DeepEqual(old.Pose, m.Pose) {
			m.Pose.Provenance.Author = author
		}
		old.Pose = m.Pose
		if !reflect.DeepEqual(old, *m) {
			m.Provenance.Author = author
		}
	}
}
